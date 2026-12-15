<?php
declare(strict_types=1);

namespace SilkCRM;

/** Podpis żądań REST API według https://silkcrm.net/api („Podpis żądań”). */
final class Signing
{
    /** Sześć wierszy rozdzielonych znakiem nowej linii, bez niego na końcu. */
    public static function payload(string $timestamp, string $nonce, string $method, string $path, string $body): string
    {
        return implode("\n", ['v1', $timestamp, $nonce, strtoupper($method), $path, hash('sha256', $body)]);
    }

    public static function sign(#[\SensitiveParameter] string $secret, string $timestamp, string $nonce, string $method, string $path, string $body): string
    {
        return 'v1=' . hash_hmac('sha256', self::payload($timestamp, $nonce, $method, $path, $body), $secret);
    }

    public static function isIdempotencyKey(?string $value): bool
    {
        return $value !== null && preg_match('/\A[A-Za-z0-9_\-:.]{1,255}\z/', $value) === 1;
    }

    /** Te same części dają zawsze ten sam klucz, taki sam jak w klientach TypeScript i Python. */
    public static function idempotencyKeyFrom(string|int ...$parts): string
    {
        $source = implode(':', $parts);
        $safe = preg_replace('/[^A-Za-z0-9_\-:.]/u', '-', $source)
            ?? throw new SilkClientException('idempotency_key_invalid', 'Części klucza idempotencji muszą być tekstem UTF-8.');
        if ($safe === $source && self::isIdempotencyKey($safe)) {
            return $safe;
        }
        return substr($safe, 0, 200) . '.' . substr(hash('sha256', $source), 0, 16);
    }
}
