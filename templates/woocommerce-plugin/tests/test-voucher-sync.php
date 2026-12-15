<?php
// Test na symulatorze, z atrapami WordPressa: SILK_API_URL=http://127.0.0.1:4010 php tests/test-voucher-sync.php
declare(strict_types=1);

define('ABSPATH', __DIR__);
define('SILK_API_KEY', 'silk_sim_shop');
define('SILK_SIGNING_SECRET', 'silk_sim_sig_shop');
define('SILK_API_URL', getenv('SILK_API_URL') ?: 'http://127.0.0.1:4010');
if (getenv('TEST_LIVE') === '1') {
    define('SILK_LIVE', true);
}

$orders = $scheduled = [];
function wc_get_order($id) { return $GLOBALS['orders'][$id] ?? false; }
function wc_format_decimal($value, int $places): string { return number_format((float) $value, $places, '.', ''); }
function as_schedule_single_action(int $time, string $hook, array $args): void { $GLOBALS['scheduled'][] = [$hook, $args]; }
function is_wp_error($value): bool { return $value === null; }
function wp_remote_request(string $url, array $args): ?array
{
    if ($GLOBALS['offline'] ?? false) {
        return null;
    }
    return SilkCRM\Client::curlTransport($args['method'], $url, $args['headers'], $args['body'], (float) $args['timeout']);
}
function wp_remote_retrieve_headers(array $response): array { return $response['headers']; }
function wp_remote_retrieve_response_code(array $response): int { return $response['status']; }
function wp_remote_retrieve_body(array $response): string { return $response['body']; }

final class WC_Order_Item_Product
{
    private array $meta = [];
    public function __construct(public bool $voucher, private int $quantity, private float $subtotal, private float $total) {}
    public function get_quantity(): int { return $this->quantity; }
    public function get_subtotal(): string { return (string) $this->subtotal; }
    public function get_subtotal_tax(): string { return '0'; }
    public function get_total(): string { return (string) $this->total; }
    public function get_total_tax(): string { return '0'; }
    public function get_product(): object
    {
        return new class ($this->voucher) {
            public function __construct(private bool $voucher) {}
            public function get_meta(string $key): string { return $this->voucher ? 'yes' : ''; }
        };
    }
    public function get_meta(string $key) { return $this->meta[$key] ?? ''; }
    public function update_meta_data(string $key, $value): void { $this->meta[$key] = $value; }
    public function save(): void {}
}

final class WC_Order
{
    public array $notes = [];
    public function __construct(private int $id, private array $items, private string $currency = 'PLN', private string $phone = '500100200', private bool $paid = true) {}
    public function get_id(): int { return $this->id; }
    public function get_order_number(): string { return (string) $this->id; }
    public function is_paid(): bool { return true; }
    public function get_date_paid(): ?string { return $this->paid ? '2026-11-06' : null; }
    public function get_currency(): string { return $this->currency; }
    public function get_items(): array { return $this->items; }
    public function get_billing_phone(): string { return $this->phone; }
    public function get_billing_email(): string { return ''; }
    public function get_billing_first_name(): string { return 'Anna'; }
    public function get_billing_last_name(): string { return ''; }
    public function add_order_note(string $note): void { $this->notes[] = $note; }
}

require __DIR__ . '/../silkcrm/silkcrm.php';
require __DIR__ . '/../includes/class-voucher-sync.php';

function same(mixed $expected, mixed $actual, string $name): void
{
    if ($expected !== $actual) {
        fwrite(STDERR, "{$name}: oczekiwano " . json_encode($expected, JSON_UNESCAPED_UNICODE) . ', jest ' . json_encode($actual, JSON_UNESCAPED_UNICODE) . "\n");
        exit(1);
    }
}
$silk = new SilkCRM\Client(SILK_API_KEY, SILK_SIGNING_SECRET, SILK_API_URL);
$vouchers = static function (int $order) use ($silk): array {
    try {
        return $silk->getOrder((string) $order, ['shop' => 'woocommerce'])->data['vouchers'];
    } catch (SilkCRM\SilkApiException) {
        return [];
    }
};

// Dwie sztuki po 100 zł z rabatem na pozycji 33,33 zł i zwykły produkt obok.
$orders[501] = new WC_Order(501, [11 => new WC_Order_Item_Product(true, 2, 200.0, 166.67), 12 => new WC_Order_Item_Product(false, 1, 50.0, 50.0)]);
SilkCRM_Voucher_Sync::run_issue(501);
if (!defined('SILK_LIVE')) {
    same([], $vouchers(501), 'próba niczego nie wydaje');
    same(2, count($orders[501]->notes), 'próba zostawia notatki');
    exit("woocommerce, próba: OK\n");
}
SilkCRM_Voucher_Sync::run_issue(501);
$issued = $vouchers(501);
same([8334, 8333], array_column($issued, 'paid_cents'), 'zapłata podzielona co do grosza');
same([10000, 10000], array_column($issued, 'amount_cents'), 'wartość bez rabatu');
// Po sprzedaży ktoś odznacza produkt. Zwrot i tak musi unieważnić vouchery.
$orders[501]->get_items()[11]->voucher = false;
SilkCRM_Voucher_Sync::run_void(501);
same(['void', 'void'], array_column($vouchers(501), 'status'), 'pełny zwrot unieważnia');

$orders[502] = new WC_Order(502, [21 => new WC_Order_Item_Product(true, 1, 100.0, 100.0)], 'EUR');
SilkCRM_Voucher_Sync::run_issue(502);
same([], $vouchers(502), 'obca waluta');

// „Za pobraniem”: status mówi „opłacone”, ale daty zapłaty nie ma.
$orders[505] = new WC_Order(505, [51 => new WC_Order_Item_Product(true, 1, 100.0, 100.0)], paid: false);
SilkCRM_Voucher_Sync::run_issue(505);
same([], $vouchers(505), 'bez wpłaty nie ma vouchera');

$orders[506] = new WC_Order(506, [61 => new WC_Order_Item_Product(true, 1, 100.0, 0.0)]);
SilkCRM_Voucher_Sync::run_issue(506);
same([], $vouchers(506), 'kupon 100% nie wydaje vouchera');

$orders[503] = new WC_Order(503, [31 => new WC_Order_Item_Product(true, 1, 9000.0, 9000.0)]);
SilkCRM_Voucher_Sync::run_issue(503);
same(true, str_contains($orders[503]->notes[0], 'voucher_amount_out_of_range'), 'trwała odmowa trafia do notatki');
same([], $scheduled, 'trwała odmowa bez ponowienia');

$orders[504] = new WC_Order(504, [41 => new WC_Order_Item_Product(true, 1, 100.0, 100.0)]);
$offline = true;
SilkCRM_Voucher_Sync::run_issue(504);
same([['silkcrm_issue_vouchers', [504, 2]]], $scheduled, 'brak sieci = ponowienie w kolejce');
same([], $orders[504]->notes, 'brak sieci bez alarmu');
SilkCRM_Voucher_Sync::run_issue(504, 6);
same(true, str_contains($orders[504]->notes[0], 'network_error'), 'ostatnia próba zostawia notatkę');
echo "woocommerce, zapis: OK\n";
