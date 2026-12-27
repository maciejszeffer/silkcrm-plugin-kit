<?php
declare(strict_types=1);

namespace SilkCRM;

final class SilkResult
{
    public function __construct(
        public readonly int $status,
        /** Tablica z odpowiedzi JSON; dla pliku PDF napis z bajtami. */
        public readonly array|string $data,
        /** true = próba: Silk niczego nie zapisał. */
        public readonly bool $dryRun,
        /** true = powtórka wcześniejszej odpowiedzi dla tego samego klucza idempotencji. */
        public readonly bool $replayed,
        public readonly ?string $keyExpiresAt,
    ) {
    }
}

/**
 * Klient REST API SilkCRM. PHP 8.1+, bez zależności, wyłącznie serwer.
 *
 * Zapisy są próbą (Silk-Dry-Run: 1), dopóki nie ustawisz `live: true`. Klucz salonu trafia wyłącznie
 * na https://app.silkcrm.net, a klucz symulatora wyłącznie na localhost.
 */
final class Client
{
    use Operations;

    private const PRODUCTION_ORIGIN = 'https://app.silkcrm.net';
    private const API_PREFIX = '/api/rest/v1';
    private const RETRYABLE_CODES = ['rate_limited', 'signature_unavailable', 'service_unavailable', 'idempotency_in_progress'];

    public readonly string $origin;

    /** @var callable(string, string, array<string, string>, string, float): array{status: int, headers: array<string, string>, body: string} */
    private $transport;
    /** @var callable(float): void */
    private $sleep;

    /**
     * @param float         $timeout   Domyślnie 30 s: pobranie faktury PDF trwa do 20 s.
     * @param callable|null $transport Własna wysyłka (np. wp_remote_request). Nie może iść za przekierowaniami,
     *                                 a brak odpowiedzi zgłasza przez SilkNetworkException.
     */
    public function __construct(
        #[\SensitiveParameter] private readonly string $apiKey,
        #[\SensitiveParameter] private readonly string $signingSecret,
        string $baseUrl = self::PRODUCTION_ORIGIN,
        public readonly bool $live = false,
        private readonly float $timeout = 30.0,
        private readonly int $maxAttempts = 4,
        private readonly float $maxRetryDelay = 60.0,
        ?callable $transport = null,
        ?callable $sleep = null,
    ) {
        if ($apiKey === '' || $signingSecret === '') {
            throw new SilkClientException('config_missing_credentials', 'Ustaw SILK_API_KEY i SILK_SIGNING_SECRET poza kodem wtyczki.');
        }
        $this->origin = self::checkedOrigin($baseUrl, $apiKey);
        $this->transport = $transport ?? [self::class, 'curlTransport'];
        $this->sleep = $sleep ?? static function (float $seconds): void {
            usleep((int) ($seconds * 1_000_000));
        };
    }

    /** SILK_API_KEY, SILK_SIGNING_SECRET, opcjonalnie SILK_API_URL i SILK_LIVE=1. */
    public static function fromEnv(): self
    {
        $url = (string) getenv('SILK_API_URL');
        return new self((string) getenv('SILK_API_KEY'), (string) getenv('SILK_SIGNING_SECRET'), $url !== '' ? $url : self::PRODUCTION_ORIGIN, getenv('SILK_LIVE') === '1');
    }

    /** Bez klucza i sekretu w var_dump i print_r. */
    public function __debugInfo(): array
    {
        return ['origin' => $this->origin, 'live' => $this->live];
    }

    public function __serialize(): array
    {
        throw new \LogicException('Klienta nie wolno serializować: trafiłby z kluczem do pamięci podręcznej albo bazy.');
    }

    protected function call(string $operation, array $path, ?array $body = null, array $query = [], ?string $idempotencyKey = null): SilkResult
    {
        $definition = self::$operations[$operation];
        $fullPath = self::buildPath($definition['path'], $definition['query'], $path, $query);
        // Jedna serializacja: podpisujemy dokładnie te bajty, które wychodzą.
        $raw = $body === null ? '' : json_encode($body === [] ? new \stdClass() : $body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION | JSON_THROW_ON_ERROR);
        $headers = ['Accept' => $definition['binary'] ? 'application/pdf, application/json' : 'application/json', 'Authorization' => 'Bearer ' . $this->apiKey];
        if ($definition['write']) {
            if (!Signing::isIdempotencyKey($idempotencyKey)) {
                throw new SilkClientException('idempotency_key_invalid', 'Zapis wymaga klucza idempotencji: 1-255 znaków A-Z a-z 0-9 _ - : .');
            }
            $headers['Content-Type'] = 'application/json';
            $headers['Idempotency-Key'] = $idempotencyKey;
            if (!$this->live) {
                $headers['Silk-Dry-Run'] = '1';
            }
        }

        for ($attempt = 1; ; $attempt++) {
            $last = $attempt >= max(1, $this->maxAttempts);
            $timestamp = (string) time();
            $nonce = bin2hex(random_bytes(16));
            $signed = $headers + [
                'Silk-Timestamp' => $timestamp,
                'Silk-Nonce' => $nonce,
                'Silk-Signature' => Signing::sign($this->signingSecret, $timestamp, $nonce, $definition['method'], $fullPath, $raw),
            ];
            try {
                $response = ($this->transport)($definition['method'], $this->origin . $fullPath, $signed, $raw, $this->timeout);
            } catch (SilkNetworkException) {
                if ($last) {
                    throw new SilkClientException('network_error', "Brak odpowiedzi z {$this->origin}. Zapis mógł dotrzeć: ponów z tym samym kluczem idempotencji.");
                }
                ($this->sleep)(self::backoff($attempt));
                continue;
            }
            $status = $response['status'];
            $responseHeaders = array_change_key_case($response['headers'], CASE_LOWER);
            if ($status >= 200 && $status < 300) {
                // Nagłówek próby nie wchodzi do podpisu, więc pośrednik może go zgubić. Nie udajemy wtedy, że wszystko gra.
                if ($definition['write'] && !$this->live && ($responseHeaders['silk-dry-run'] ?? '') !== '1') {
                    throw new SilkClientException('dry_run_not_honored', 'Żądanie wyszło jako próba, ale odpowiedź tego nie potwierdza. Zapis mógł powstać naprawdę: sprawdź go w Silku i poszukaj pośrednika, który zmienia nagłówki.');
                }
                return $definition['binary'] ? self::toFile($status, $responseHeaders, $response['body']) : self::toResult($status, $responseHeaders, $response['body'], $definition['write']);
            }
            if ($status >= 300 && $status < 400) {
                throw new SilkClientException('redirect_refused', 'API odpowiedziało przekierowaniem. Klient nie wysyła klucza pod inny adres.');
            }
            $error = self::toApiException($status, $response['body']);
            $retryAfter = $responseHeaders['retry-after'] ?? '';
            $delay = preg_match('/\A[0-9]+\z/', $retryAfter) === 1 ? (float) $retryAfter : self::backoff($attempt);
            if ($last || !in_array($error->errorCode, self::RETRYABLE_CODES, true) || $delay > $this->maxRetryDelay) {
                throw $error;
            }
            ($this->sleep)($delay);
        }
    }

    private static function checkedOrigin(string $baseUrl, #[\SensitiveParameter] string $apiKey): string
    {
        $url = parse_url($baseUrl);
        if ($url === false || isset($url['user']) || isset($url['pass']) || isset($url['query']) || isset($url['fragment']) || !in_array($url['path'] ?? '', ['', '/'], true)) {
            throw new SilkClientException('config_host_not_allowed', 'SILK_API_URL to sam adres serwera, bez ścieżki i parametrów.');
        }
        $scheme = strtolower($url['scheme'] ?? '');
        $host = strtolower($url['host'] ?? '');
        $port = $url['port'] ?? null;
        $loopback = $scheme === 'http' && in_array($host, ['127.0.0.1', 'localhost', '[::1]'], true);
        if (!$loopback && !($scheme === 'https' && $host === 'app.silkcrm.net' && in_array($port, [null, 443], true))) {
            throw new SilkClientException('config_host_not_allowed', 'Dozwolone adresy to ' . self::PRODUCTION_ORIGIN . ' i symulator na localhost.');
        }
        if (str_starts_with($apiKey, 'silk_sim_') !== $loopback) {
            throw new SilkClientException('config_key_host_mismatch', 'Klucz silk_sim_ działa tylko z symulatorem, a klucz salonu tylko z produkcją.');
        }
        return $loopback ? "http://{$host}" . ($port !== null ? ":{$port}" : '') : self::PRODUCTION_ORIGIN;
    }

    private static function buildPath(string $template, array $allowedQuery, array $path, array $query): string
    {
        foreach ($path as $name => $value) {
            // „.” i „..” zmieniłyby trasę po normalizacji adresu.
            if (trim($value) === '' || $value === '.' || $value === '..') {
                throw new SilkClientException('path_param_invalid', "Parametr {$name} musi być niepustym identyfikatorem.");
            }
            $template = str_replace('{' . $name . '}', rawurlencode($value), $template);
        }
        $present = [];
        foreach ($query as $name => $value) {
            if ($value === null) {
                continue;
            }
            if (!in_array($name, $allowedQuery, true)) {
                throw new SilkClientException('query_param_unknown', "Operacja nie ma parametru {$name}.");
            }
            $present[$name] = (string) $value;
        }
        $suffix = http_build_query($present, '', '&', PHP_QUERY_RFC3986);
        return self::API_PREFIX . $template . ($suffix !== '' ? "?{$suffix}" : '');
    }

    private static function toResult(int $status, array $headers, string $body, bool $write): SilkResult
    {
        $data = json_decode($body, true);
        if (!is_array($data) || ($data !== [] && array_is_list($data))) {
            throw new SilkClientException('response_invalid', 'Odpowiedź API nie jest obiektem JSON.');
        }
        $flag = $data['dry_run'] ?? null;
        $dryRun = is_bool($flag) ? $flag : $write && ($headers['silk-dry-run'] ?? '') === '1';
        return new SilkResult($status, $data, $dryRun, ($headers['idempotent-replay'] ?? '') === 'true', $headers['silk-key-expires-at'] ?? null);
    }

    private static function toFile(int $status, array $headers, string $body): SilkResult
    {
        // Strona błędu pośrednika z kodem 200 nie może zostać zapisana jako faktura.
        if (!str_starts_with(strtolower($headers['content-type'] ?? ''), 'application/pdf')) {
            throw new SilkClientException('response_invalid', 'Odpowiedź API nie jest plikiem PDF.');
        }
        return new SilkResult($status, $body, false, false, $headers['silk-key-expires-at'] ?? null);
    }

    private static function toApiException(int $status, string $body): SilkApiException
    {
        $decoded = json_decode($body, true);
        $error = is_array($decoded) && is_array($decoded['error'] ?? null) ? $decoded['error'] : [];
        return new SilkApiException(
            $status,
            is_string($error['code'] ?? null) ? $error['code'] : 'unexpected_response',
            is_string($error['message'] ?? null) ? $error['message'] : 'API odpowiedziało w nieznanym kształcie.',
            is_array($error['details'] ?? null) ? $error['details'] : [],
            is_string($error['request_id'] ?? null) ? $error['request_id'] : null,
        );
    }

    private static function backoff(int $attempt): float
    {
        return 0.5 * 2 ** ($attempt - 1) + random_int(0, 250) / 1000;
    }

    public static function curlTransport(string $method, string $url, array $headers, string $body, float $timeout): array
    {
        $received = [];
        $lines = [];
        foreach ($headers as $name => $value) {
            $lines[] = "{$name}: {$value}";
        }
        $handle = curl_init($url);
        curl_setopt_array($handle, [
            CURLOPT_CUSTOMREQUEST => $method,
            CURLOPT_HTTPHEADER => $lines,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_TIMEOUT_MS => (int) ($timeout * 1000),
            CURLOPT_HEADERFUNCTION => static function ($_handle, string $line) use (&$received): int {
                $parts = explode(':', $line, 2);
                if (count($parts) === 2) {
                    $received[strtolower(trim($parts[0]))] = trim($parts[1]);
                }
                return strlen($line);
            },
        ]);
        if ($body !== '') {
            curl_setopt($handle, CURLOPT_POSTFIELDS, $body);
        }
        $response = curl_exec($handle);
        if (!is_string($response)) {
            throw new SilkNetworkException('cURL: ' . curl_errno($handle));
        }
        return ['status' => (int) curl_getinfo($handle, CURLINFO_RESPONSE_CODE), 'headers' => $received, 'body' => $response];
    }
}
