<?php
declare(strict_types=1);

use SilkCRM\Client;
use SilkCRM\Signing;
use SilkCRM\SilkApiException;
use SilkCRM\SilkClientException;
use SilkCRM\SilkNetworkException;

defined('ABSPATH') || exit;

final class SilkCRM_Order_Sync
{
    /** Produkt: '' | 'voucher' | 'pass'. */
    public const TYPE_META = '_silkcrm_type';
    public const TEMPLATE_META = '_silkcrm_pass_template';
    /** Pozycja zamówienia: numer sztuki => identyfikator w Silku. */
    private const ISSUED_META = '_silkcrm_issued';
    private const SHOP = 'woocommerce';
    private const NAMES = ['voucher' => 'voucher', 'pass' => 'karnet'];
    private const MAX_ATTEMPTS = 6;
    /** Reszta odmów nie minie sama: wymaga decyzji człowieka. */
    private const TRANSIENT_CODES = ['network_error', 'rate_limited', 'service_unavailable', 'signature_unavailable', 'idempotency_in_progress', 'internal_error'];
    /** Odmowa dotyczy jednej pozycji, więc reszta zamówienia idzie dalej. Inne kody (klucz, plan) zatrzymują całość. */
    private const ITEM_STATUSES = [400, 404, 409, 422];
    private const HINTS = [
        'config_missing_credentials' => 'W wp-config.php brakuje SILK_API_KEY albo SILK_SIGNING_SECRET.',
        'config_order_prefix_invalid' => 'SILK_ORDER_PREFIX w wp-config.php może mieć do 12 liter, cyfr i myślników.',
        'dry_run_not_honored' => 'Próba mogła zapisać naprawdę. Sprawdź to zamówienie w Silku.',
        'unauthorized' => 'Silk nie zna tego klucza: mógł zostać odwołany.',
        'insufficient_scope' => 'Klucz potrzebuje uprawnień „Tylko odczyt” i „Sklep internetowy”.',
        'client_identity_required' => 'W zamówieniu brakuje telefonu i e-maila klientki.',
        'voucher_amount_out_of_range' => 'Kwota jest poza zakresem, który salon ustawił dla voucherów.',
        'payment_exceeds_value' => 'Cena w sklepie jest wyższa niż cena szablonu karnetu w Silku.',
        'pass_template_missing' => 'Produkt nie ma wybranego szablonu karnetu.',
        'pass_template_not_sellable' => 'Salon nie sprzedaje już tego szablonu. Wybierz w produkcie inny.',
        'idempotency_key_reused' => 'Dane zamówienia zmieniły się po poprzedniej próbie, która mogła się udać. Sprawdź to zamówienie w Silku.',
    ];

    public static function run_issue(int $order_id, int $attempt = 1): void
    {
        self::guarded('silkcrm_issue', $order_id, $attempt, [self::class, 'issue']);
    }

    public static function run_void(int $order_id, int $attempt = 1): void
    {
        self::guarded('silkcrm_void', $order_id, $attempt, [self::class, 'void']);
    }

    private static function guarded(string $hook, int $order_id, int $attempt, callable $work): void
    {
        $order = wc_get_order($order_id);
        if (!$order instanceof WC_Order || !self::concerns($order)) {
            return;
        }
        try {
            $work($order, self::client());
        } catch (SilkApiException | SilkClientException $error) {
            if (self::is_transient($error) && $attempt < self::MAX_ATTEMPTS) {
                as_schedule_single_action(time() + 60 * 2 ** $attempt, $hook, [$order_id, $attempt + 1], 'silkcrm');
                return;
            }
            $what = $hook === 'silkcrm_void' ? 'unieważnić vouchera albo karnetu' : 'wydać vouchera albo karnetu';
            $order->add_order_note("SilkCRM: nie udało się {$what}. " . self::explain($error));
        }
    }

    /** Awaria pośrednika (np. 502 ze stroną HTML) nie niesie kodu Silka, więc rozstrzyga status. Ponowienie ma ten sam klucz idempotencji. */
    private static function is_transient(SilkApiException|SilkClientException $error): bool
    {
        return in_array($error->errorCode, self::TRANSIENT_CODES, true) || ($error instanceof SilkApiException && $error->status >= 500);
    }

    public static function issue(WC_Order $order, Client $silk): void
    {
        // Sam status nie wystarcza: zamówienie za pobraniem jest „w realizacji” przed zapłatą i nie ma wtedy daty płatności.
        if (!$order->is_paid() || !$order->get_date_paid()) {
            return;
        }
        // Druga kontrola pobrania: datę płatności potrafi dopisać inna wtyczka albo import zamówień.
        if ($order->get_payment_method() === 'cod' && !$order->has_status('completed')) {
            return;
        }
        if ($order->get_currency() !== 'PLN') {
            $order->add_order_note('SilkCRM: nic nie wydano, bo zamówienie nie jest w PLN.');
            return;
        }
        foreach ($order->get_items() as $item_id => $item) {
            $type = self::item_type($item);
            if ($type === '') {
                continue;
            }
            try {
                self::issue_item($order, $silk, (int) $item_id, $item, $type);
            } catch (SilkApiException $error) {
                if (!in_array($error->status, self::ITEM_STATUSES, true) || in_array($error->errorCode, self::TRANSIENT_CODES, true)) {
                    throw $error;
                }
                $order->add_order_note("SilkCRM: nie wydano: {$item->get_name()}. " . self::explain($error));
            }
        }
    }

    private static function issue_item(WC_Order $order, Client $silk, int $item_id, WC_Order_Item_Product $item, string $type): void
    {
        $quantity = (int) $item->get_quantity();
        $issued = (array) ($item->get_meta(self::ISSUED_META) ?: []);
        $template = (string) self::product($item)?->get_meta(self::TEMPLATE_META);
        $tried = 0;
        if ($type === 'pass' && $template === '') {
            $order->add_order_note("SilkCRM: nie wydano: {$item->get_name()}. " . self::HINTS['pass_template_missing']);
            return;
        }
        if ((float) $item->get_total() <= 0) {
            $order->add_order_note("SilkCRM: nie wydano: {$item->get_name()}. Pozycja kosztowała 0 zł (np. kupon 100%). Jeśli to prezent, wydaj go w salonie.");
            return;
        }
        for ($unit = 0; $unit < $quantity; $unit++) {
            if (isset($issued[$unit])) {
                continue;
            }
            $line = "{$item_id}-{$unit}";
            $body = [
                'external_order_id' => self::order_number($order),
                'external_order_line_id' => $line,
                'shop' => self::SHOP,
                'paid_cents' => self::unit_cents((float) $item->get_total() + (float) $item->get_total_tax(), $quantity, $unit),
                'client' => self::client_data($order),
            ];
            $key = Signing::idempotencyKeyFrom('wc' . self::prefix(), $order->get_id(), $line, $type);
            try {
                $result = $type === 'pass'
                    ? $silk->createPass($body + ['template_id' => $template], $key)
                    : $silk->createVoucher($body + ['amount_cents' => self::unit_cents((float) $item->get_subtotal() + (float) $item->get_subtotal_tax(), $quantity, $unit)], $key);
            } catch (SilkApiException $error) {
                $existing = $error->details['existing_id'] ?? null;
                if ($error->errorCode !== 'order_line_already_fulfilled' || !is_string($existing)) {
                    throw $error;
                }
                self::remember($item, $issued, $unit, $existing);
                $order->add_order_note("SilkCRM: ta pozycja była już wydana w Silku (numer {$existing}). Nic nowego nie powstało.");
                continue;
            }
            if ($result->dryRun) {
                $tried++;
                continue;
            }
            // Zapis po każdej sztuce: przerwane zadanie wróci i dokończy resztę.
            self::remember($item, $issued, $unit, (string) $result->data['id']);
            $order->add_order_note($type === 'pass'
                ? "SilkCRM: wydano karnet, liczba wejść: {$result->data['uses_total']}."
                : 'SilkCRM: wydano voucher na ' . wc_format_decimal($result->data['amount_cents'] / 100, 2) . ' zł.');
        }
        if ($tried > 0) {
            $order->add_order_note('SilkCRM: próba udana, ' . self::NAMES[$type] . " NIE powstał (sztuk: {$tried}). Prawdziwe zapisy włącza SILK_LIVE w wp-config.php.");
        }
    }

    private static function remember(WC_Order_Item_Product $item, array &$issued, int $unit, string $id): void
    {
        $issued[$unit] = $id;
        $item->update_meta_data(self::ISSUED_META, $issued);
        $item->save();
    }

    /** Pyta Silka o stan zamówienia, bo odpowiedź na wydanie mogła nie dotrzeć do sklepu. */
    public static function void(WC_Order $order, Client $silk): void
    {
        $number = self::order_number($order);
        try {
            $state = $silk->getOrder($number, ['shop' => self::SHOP])->data;
        } catch (SilkApiException $error) {
            if ($error->errorCode === 'not_found') {
                return;
            }
            throw $error;
        }
        foreach (['voucher' => $state['vouchers'], 'pass' => $state['passes']] as $type => $funds) {
            foreach ($funds as $fund) {
                if ($fund['status'] === 'void') {
                    continue;
                }
                $body = ['external_order_id' => $number, 'shop' => self::SHOP, 'reason' => 'Zwrot lub anulowanie zamówienia w sklepie'];
                $key = Signing::idempotencyKeyFrom('wc' . self::prefix(), $order->get_id(), $fund['id'], 'void');
                $name = self::NAMES[$type];
                try {
                    $result = $type === 'pass' ? $silk->voidPass($fund['id'], $body, $key) : $silk->voidVoucher($fund['id'], $body, $key);
                    $order->add_order_note($result->dryRun ? "SilkCRM: próba unieważnienia udana, {$name} bez zmian." : "SilkCRM: {$name} unieważniony.");
                } catch (SilkApiException $error) {
                    if (!in_array($error->errorCode, ['fund_partially_used', 'fund_already_closed'], true)) {
                        throw $error;
                    }
                    $order->add_order_note("SilkCRM: {$name} był już użyty albo zamknięty i nie został unieważniony. Wyjaśnij zwrot z salonem.");
                }
            }
        }
    }

    /** Wydana pozycja liczy się także wtedy, gdy produkt ktoś potem usunął albo odznaczył. */
    public static function concerns(WC_Order $order): bool
    {
        foreach ($order->get_items() as $item) {
            if ($item->get_meta(self::ISSUED_META) || self::item_type($item) !== '') {
                return true;
            }
        }
        return false;
    }

    private static function item_type(WC_Order_Item_Product $item): string
    {
        $type = (string) self::product($item)?->get_meta(self::TYPE_META);
        return isset(self::NAMES[$type]) ? $type : '';
    }

    /** Ustawienie stoi na produkcie głównym, a pozycja zamówienia wskazuje wariant. */
    private static function product(WC_Order_Item_Product $item): ?WC_Product
    {
        return wc_get_product($item->get_product_id()) ?: null;
    }

    /** Numer, po którym recepcja znajdzie zakup. Drugi sklep tego samego salonu potrzebuje własnego SILK_ORDER_PREFIX. */
    private static function order_number(WC_Order $order): string
    {
        return self::prefix() . $order->get_order_number();
    }

    private static function prefix(): string
    {
        $prefix = defined('SILK_ORDER_PREFIX') ? (string) constant('SILK_ORDER_PREFIX') : '';
        if (preg_match('/\A[A-Za-z0-9-]{0,12}\z/', $prefix) !== 1) {
            throw new SilkClientException('config_order_prefix_invalid', 'SILK_ORDER_PREFIX: do 12 liter, cyfr i myślników.');
        }
        return $prefix;
    }

    private static function explain(SilkApiException|SilkClientException $error): string
    {
        $request = $error instanceof SilkApiException && $error->requestId ? " Nr zgłoszenia: {$error->requestId}." : '';
        return (self::HINTS[$error->errorCode] ?? 'Sprawdź zamówienie ręcznie.') . " Kod: {$error->errorCode}.{$request}";
    }

    /** Dzieli kwotę pozycji na sztuki co do grosza: reszta trafia do pierwszych sztuk. */
    private static function unit_cents(float $total, int $quantity, int $unit): int
    {
        $cents = (int) round($total * 100);
        return intdiv($cents, $quantity) + ($unit < $cents % $quantity ? 1 : 0);
    }

    /** Bez zgód marketingowych: zakup nią nie jest. Dodaj je tylko wtedy, gdy sklep zbiera osobną zgodę z datą. */
    private static function client_data(WC_Order $order): array
    {
        return array_filter([
            'phone' => trim((string) $order->get_billing_phone()),
            'email' => trim((string) $order->get_billing_email()),
            'first_name' => trim((string) $order->get_billing_first_name()),
            'last_name' => trim((string) $order->get_billing_last_name()),
        ], static fn (string $value): bool => $value !== '');
    }

    public static function client(int $maxAttempts = 2, float $timeout = 20.0): Client
    {
        $setting = static fn (string $name): string => defined($name) ? (string) constant($name) : '';
        return new Client(
            $setting('SILK_API_KEY'),
            $setting('SILK_SIGNING_SECRET'),
            ...($setting('SILK_API_URL') !== '' ? ['baseUrl' => $setting('SILK_API_URL')] : []),
            live: defined('SILK_LIVE') && constant('SILK_LIVE') === true,
            timeout: $timeout,
            maxAttempts: $maxAttempts,
            maxRetryDelay: 5.0,
            transport: [self::class, 'wp_transport'],
        );
    }

    public static function wp_transport(string $method, string $url, array $headers, string $body, float $timeout): array
    {
        $response = wp_remote_request($url, ['method' => $method, 'headers' => $headers, 'body' => $body, 'timeout' => $timeout, 'redirection' => 0]);
        if (is_wp_error($response)) {
            throw new SilkNetworkException('wp_remote_request');
        }
        $received = wp_remote_retrieve_headers($response);
        return [
            'status' => (int) wp_remote_retrieve_response_code($response),
            'headers' => array_map(static fn ($value): string => is_array($value) ? (string) end($value) : (string) $value, is_array($received) ? $received : $received->getAll()),
            'body' => wp_remote_retrieve_body($response),
        ];
    }
}
