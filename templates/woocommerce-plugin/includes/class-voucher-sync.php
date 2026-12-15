<?php
declare(strict_types=1);

use SilkCRM\Client;
use SilkCRM\Signing;
use SilkCRM\SilkApiException;
use SilkCRM\SilkClientException;
use SilkCRM\SilkNetworkException;

defined('ABSPATH') || exit;

final class SilkCRM_Voucher_Sync
{
    public const PRODUCT_FLAG = '_silkcrm_voucher';
    private const ISSUED_META = '_silkcrm_issued';
    private const MAX_ATTEMPTS = 6;
    /** Reszta odmów nie minie sama: wymaga decyzji człowieka. */
    private const TRANSIENT_CODES = ['network_error', 'rate_limited', 'service_unavailable', 'signature_unavailable', 'idempotency_in_progress', 'internal_error'];

    public static function run_issue(int $order_id, int $attempt = 1): void
    {
        self::guarded('silkcrm_issue_vouchers', $order_id, $attempt, [self::class, 'issue']);
    }

    public static function run_void(int $order_id, int $attempt = 1): void
    {
        self::guarded('silkcrm_void_vouchers', $order_id, $attempt, [self::class, 'void']);
    }

    private static function guarded(string $hook, int $order_id, int $attempt, callable $work): void
    {
        $order = wc_get_order($order_id);
        if (!$order || !self::has_vouchers($order)) {
            return;
        }
        try {
            $work($order, self::client());
        } catch (SilkApiException | SilkClientException $error) {
            if (in_array($error->errorCode, self::TRANSIENT_CODES, true) && $attempt < self::MAX_ATTEMPTS) {
                as_schedule_single_action(time() + 60 * 2 ** $attempt, $hook, [$order_id, $attempt + 1], 'silkcrm');
                return;
            }
            $request = $error instanceof SilkApiException && $error->requestId ? " Nr zgłoszenia: {$error->requestId}." : '';
            $order->add_order_note("SilkCRM: nie udało się obsłużyć vouchera ({$error->errorCode}).{$request} Sprawdź zamówienie ręcznie.");
        }
    }

    public static function issue(WC_Order $order, Client $silk): void
    {
        // Sam status nie dowodzi wpłaty. Datę zapłaty WooCommerce ustawia po płatności albo po zakończeniu zamówienia.
        if (!$order->is_paid() || !$order->get_date_paid()) {
            return;
        }
        if ($order->get_currency() !== 'PLN') {
            $order->add_order_note('SilkCRM: voucher niewydany, bo zamówienie nie jest w PLN.');
            return;
        }
        $number = (string) $order->get_order_number();
        foreach (self::voucher_items($order) as $item_id => $item) {
            $quantity = (int) $item->get_quantity();
            if ((float) $item->get_total() <= 0) {
                $order->add_order_note('SilkCRM: voucher niewydany, bo pozycja kosztowała 0 zł (np. kupon 100%). Jeśli to prezent, wydaj go w salonie.');
                continue;
            }
            $issued = (array) ($item->get_meta(self::ISSUED_META) ?: []);
            for ($unit = 0; $unit < $quantity; $unit++) {
                if (isset($issued[$unit])) {
                    continue;
                }
                $line = "{$item_id}-{$unit}";
                $result = $silk->createVoucher(
                    [
                        'external_order_id' => $number,
                        'external_order_line_id' => $line,
                        'shop' => 'woocommerce',
                        'amount_cents' => self::unit_cents((float) $item->get_subtotal() + (float) $item->get_subtotal_tax(), $quantity, $unit),
                        'paid_cents' => self::unit_cents((float) $item->get_total() + (float) $item->get_total_tax(), $quantity, $unit),
                        'client' => self::client_data($order),
                    ],
                    Signing::idempotencyKeyFrom('wc', $order->get_id(), $line, 'voucher'),
                );
                if ($result->dryRun) {
                    $order->add_order_note('SilkCRM: próba udana, voucher NIE powstał. Prawdziwe zapisy włącza SILK_LIVE w wp-config.php.');
                    continue;
                }
                // Zapis po każdej sztuce: przerwane zadanie wróci i dokończy resztę.
                $issued[$unit] = $result->data['id'];
                $item->update_meta_data(self::ISSUED_META, $issued);
                $item->save();
                $order->add_order_note('SilkCRM: wydano voucher na ' . wc_format_decimal($result->data['amount_cents'] / 100, 2) . ' zł.');
            }
        }
    }

    /** Pyta Silka o vouchery zamówienia, bo odpowiedź na wydanie mogła nie dotrzeć do sklepu. */
    public static function void(WC_Order $order, Client $silk): void
    {
        $number = (string) $order->get_order_number();
        try {
            $vouchers = $silk->getOrder($number, ['shop' => 'woocommerce'])->data['vouchers'];
        } catch (SilkApiException $error) {
            if ($error->errorCode === 'not_found') {
                return;
            }
            throw $error;
        }
        foreach ($vouchers as $voucher) {
            if ($voucher['status'] === 'void') {
                continue;
            }
            try {
                $result = $silk->voidVoucher(
                    $voucher['id'],
                    ['external_order_id' => $number, 'shop' => 'woocommerce', 'reason' => 'Zwrot lub anulowanie zamówienia w sklepie'],
                    Signing::idempotencyKeyFrom('wc', $order->get_id(), $voucher['id'], 'void'),
                );
                $order->add_order_note($result->dryRun ? 'SilkCRM: próba unieważnienia udana, voucher bez zmian.' : 'SilkCRM: voucher unieważniony.');
            } catch (SilkApiException $error) {
                if (!in_array($error->errorCode, ['fund_partially_used', 'fund_already_closed'], true)) {
                    throw $error;
                }
                $order->add_order_note('SilkCRM: voucher był już użyty albo zamknięty i nie został unieważniony. Wyjaśnij zwrot z salonem.');
            }
        }
    }

    public static function has_vouchers(WC_Order $order): bool
    {
        return self::voucher_items($order) !== [];
    }

    /** @return array<int, WC_Order_Item_Product> */
    private static function voucher_items(WC_Order $order): array
    {
        return array_filter($order->get_items(), static function ($item): bool {
            $product = $item->get_product();
            // Wydane zostaje wydane, nawet gdy produkt zniknął albo stracił oznaczenie: inaczej zwrot nie unieważni vouchera.
            return $item->get_meta(self::ISSUED_META) || ($product && $product->get_meta(self::PRODUCT_FLAG) === 'yes');
        });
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

    private static function client(): Client
    {
        $setting = static fn (string $name): string => defined($name) ? (string) constant($name) : '';
        return new Client(
            $setting('SILK_API_KEY'),
            $setting('SILK_SIGNING_SECRET'),
            ...($setting('SILK_API_URL') !== '' ? ['baseUrl' => $setting('SILK_API_URL')] : []),
            live: defined('SILK_LIVE') && constant('SILK_LIVE') === true,
            maxAttempts: 2,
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
