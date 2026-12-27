<?php
// Test na symulatorze, z atrapami WordPressa: php tests/test-order-sync.php (próba) i TEST_LIVE=1 php tests/test-order-sync.php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    exit;
}
define('ABSPATH', __DIR__);
define('MINUTE_IN_SECONDS', 60);
define('SILK_API_KEY', 'silk_sim_shop');
define('SILK_SIGNING_SECRET', 'silk_sim_sig_shop');
define('SILK_API_URL', getenv('SILK_API_URL') ?: 'http://127.0.0.1:4010');
define('SILK_ORDER_PREFIX', 'B-');
if (getenv('TEST_LIVE') === '1') {
    define('SILK_LIVE', true);
}
const TEMPLATE = '8f1c0000-0000-4000-8000-000000000006';

$orders = $products = $scheduled = $transients = [];
$hooks = $queued = [];
function add_action(string $hook, callable $run): void { $GLOBALS['hooks'][$hook] = $run; }
function add_filter(string $hook, callable $run): void {}
function as_enqueue_async_action(string $hook, array $args): void { $GLOBALS['queued'][] = [$hook, $args]; }
function wc_get_order($id) { return $GLOBALS['orders'][$id] ?? false; }
function wc_get_product($id) { return $GLOBALS['products'][$id] ?? false; }
function wc_format_decimal($value, int $places): string { return number_format((float) $value, $places, '.', ''); }
function as_schedule_single_action(int $time, string $hook, array $args): void { $GLOBALS['scheduled'][] = [$hook, $args]; }
function get_transient(string $name) { return $GLOBALS['transients'][$name] ?? false; }
function set_transient(string $name, $value, int $ttl): void { $GLOBALS['transients'][$name] = $value; }
function is_wp_error($value): bool { return $value === null; }
function wp_remote_request(string $url, array $args): ?array
{
    if ($GLOBALS['offline'] ?? false) {
        return null;
    }
    if ($GLOBALS['bad_gateway'] ?? false) {
        return ['status' => 502, 'headers' => ['content-type' => 'text/html'], 'body' => '<html>Bad Gateway</html>'];
    }
    $response = SilkCRM\Client::curlTransport($args['method'], $url, $args['headers'], $args['body'], (float) $args['timeout']);
    // Zapis dotarł, odpowiedź już nie.
    return ($GLOBALS['lost_reply'] ?? false) ? null : $response;
}
function wp_remote_retrieve_headers(array $response): array { return $response['headers']; }
function wp_remote_retrieve_response_code(array $response): int { return $response['status']; }
function wp_remote_retrieve_body(array $response): string { return $response['body']; }

final class WC_Product
{
    public function __construct(private array $meta) {}
    public function get_meta(string $key): string { return $this->meta[$key] ?? ''; }
}

final class WC_Order_Item_Product
{
    private array $meta = [];
    public function __construct(private int $product, private int $quantity, private float $subtotal, private float $total) {}
    public function get_name(): string { return "Produkt {$this->product}"; }
    public function get_product_id(): int { return $this->product; }
    public function get_quantity(): int { return $this->quantity; }
    public function get_subtotal(): string { return (string) $this->subtotal; }
    public function get_subtotal_tax(): string { return '0'; }
    public function get_total(): string { return (string) $this->total; }
    public function get_total_tax(): string { return '0'; }
    public function get_meta(string $key) { return $this->meta[$key] ?? ''; }
    public function update_meta_data(string $key, $value): void { $this->meta[$key] = $value; }
    public function save(): void {}
}

final class WC_Order
{
    public array $notes = [];
    public bool $paid = true;
    public string $currency = 'PLN';
    public string $phone = '500100200';
    public string $method = 'stripe';
    public string $status = 'processing';
    public function __construct(private int $id, private array $items) { $GLOBALS['orders'][$id] = $this; }
    public function get_id(): int { return $this->id; }
    public function get_order_number(): string { return (string) $this->id; }
    public function is_paid(): bool { return true; }
    public function get_date_paid(): ?object { return $this->paid ? new stdClass() : null; }
    public function get_payment_method(): string { return $this->method; }
    public function has_status(string $status): bool { return $this->status === $status; }
    public function get_currency(): string { return $this->currency; }
    public function get_items(): array { return $this->items; }
    public function get_billing_phone(): string { return $this->phone; }
    public function get_billing_email(): string { return ''; }
    public function get_billing_first_name(): string { return 'Anna'; }
    public function get_billing_last_name(): string { return ''; }
    public function add_order_note(string $note): void { $this->notes[] = $note; }
}

require __DIR__ . '/../silkcrm-orders.php';

$checks = 0;
function same(mixed $expected, mixed $actual, string $name): void
{
    if ($expected !== $actual) {
        fwrite(STDERR, "{$name}: oczekiwano " . json_encode($expected, JSON_UNESCAPED_UNICODE) . ', jest ' . json_encode($actual, JSON_UNESCAPED_UNICODE) . "\n");
        exit(1);
    }
    $GLOBALS['checks']++;
}
function noted(WC_Order $order, string $text): int
{
    return count(array_filter($order->notes, static fn (string $note): bool => str_contains($note, $text)));
}
function next_error(string $code, int $times = 1): void
{
    SilkCRM\Client::curlTransport('POST', SILK_API_URL . '/__sim/next-error', [], json_encode(['code' => $code, 'times' => $times]), 5.0);
}
$silk = new SilkCRM\Client(SILK_API_KEY, SILK_SIGNING_SECRET, SILK_API_URL);
$state = static function (int $order) use ($silk): array {
    try {
        $data = $silk->getOrder("B-{$order}", ['shop' => 'woocommerce'])->data;
        return ['vouchers' => $data['vouchers'], 'passes' => $data['passes']];
    } catch (SilkCRM\SilkApiException) {
        return ['vouchers' => [], 'passes' => []];
    }
};
$nothing = ['vouchers' => [], 'passes' => []];

const VOUCHER = 1;
const PASS = 2;
const PLAIN = 3;
const PASS_EMPTY = 4;
const PASS_GONE = 5;
$products = [
    VOUCHER => new WC_Product(['_silkcrm_type' => 'voucher']),
    PASS => new WC_Product(['_silkcrm_type' => 'pass', '_silkcrm_pass_template' => TEMPLATE]),
    PLAIN => new WC_Product([]),
    PASS_EMPTY => new WC_Product(['_silkcrm_type' => 'pass']),
    PASS_GONE => new WC_Product(['_silkcrm_type' => 'pass', '_silkcrm_pass_template' => 'nie-ma-takiego']),
];

// Dwa vouchery po 100 zł z rabatem, dwa karnety po 500 zł z rabatem i zwykły produkt.
$mixed = new WC_Order(601, [
    11 => new WC_Order_Item_Product(VOUCHER, 2, 200.0, 166.67),
    12 => new WC_Order_Item_Product(PASS, 2, 1000.0, 900.01),
    13 => new WC_Order_Item_Product(PLAIN, 1, 50.0, 50.0),
]);
SilkCRM_Order_Sync::run_issue(601);
if (!defined('SILK_LIVE')) {
    same($nothing, $state(601), 'próba niczego nie wydaje');
    same(1, noted($mixed, 'voucher NIE powstał (sztuk: 2)'), 'notatka o próbie vouchera');
    same(1, noted($mixed, 'karnet NIE powstał (sztuk: 2)'), 'notatka o próbie karnetu');
    same('', $mixed->get_items()[12]->get_meta('_silkcrm_issued'), 'próba nie udaje wydania');
    exit("próba: OK, sprawdzeń: {$checks}\n");
}
SilkCRM_Order_Sync::run_issue(601);
$issued = $state(601);
same([8334, 8333], array_column($issued['vouchers'], 'paid_cents'), 'voucher: zapłata co do grosza');
same([10000, 10000], array_column($issued['vouchers'], 'amount_cents'), 'voucher: wartość bez rabatu');
same([45001, 45000], array_column($issued['passes'], 'paid_cents'), 'karnet: zapłata co do grosza');
same([TEMPLATE, TEMPLATE], array_column($issued['passes'], 'template_id'), 'karnet: wybrany szablon');
same(4, count($mixed->notes), 'powtórzone zadanie nie dokłada notatek');

// Produkt odznaczony po sprzedaży nie może zablokować zwrotu.
$flags = $products;
$products = [];
SilkCRM_Order_Sync::run_void(601);
$products = $flags;
$after = $state(601);
same(['void', 'void', 'void', 'void'], [...array_column($after['vouchers'], 'status'), ...array_column($after['passes'], 'status')], 'pełny zwrot unieważnia oba rodzaje');

$foreign = new WC_Order(602, [21 => new WC_Order_Item_Product(PASS, 1, 500.0, 500.0)]);
$foreign->currency = 'EUR';
SilkCRM_Order_Sync::run_issue(602);
same($nothing, $state(602), 'obca waluta');

$unpaid = new WC_Order(603, [31 => new WC_Order_Item_Product(PASS, 1, 500.0, 500.0)]);
$unpaid->paid = false;
SilkCRM_Order_Sync::run_issue(603);
same($nothing, $state(603), 'pobranie: przed zapłatą nic nie powstaje');

$free = new WC_Order(610, [101 => new WC_Order_Item_Product(VOUCHER, 1, 100.0, 0.0)]);
SilkCRM_Order_Sync::run_issue(610);
same($nothing, $state(610), 'kupon 100% nie wydaje vouchera');
same(1, noted($free, '0 zł'), 'kupon 100% zostawia notatkę');

// Dwa zamówienia w kolejce to dwa zadania; anulowanie i zwrot unieważniają.
foreach (['woocommerce_order_status_processing' => 601, 'woocommerce_order_status_completed' => 610, 'woocommerce_order_fully_refunded' => 601, 'woocommerce_order_status_cancelled' => 601, 'woocommerce_order_status_failed' => 601] as $hook => $id) {
    $hooks[$hook]($id);
}
same([['silkcrm_issue', [601, 1]], ['silkcrm_issue', [610, 1]], ['silkcrm_void', [601, 1]], ['silkcrm_void', [601, 1]], ['silkcrm_void', [601, 1]]], $queued, 'zadania w kolejce');

$cod = new WC_Order(611, [111 => new WC_Order_Item_Product(VOUCHER, 1, 100.0, 100.0)]);
$cod->method = 'cod';
SilkCRM_Order_Sync::run_issue(611);
same($nothing, $state(611), 'pobranie z datą płatności, ale w realizacji');
$cod->status = 'completed';
SilkCRM_Order_Sync::run_issue(611);
same(1, count($state(611)['vouchers']), 'pobranie po zakończeniu zamówienia');

// Każda zła pozycja zostawia notatkę, a dobra i tak zostaje wydana.
$partly = new WC_Order(604, [
    41 => new WC_Order_Item_Product(VOUCHER, 1, 9000.0, 9000.0),
    42 => new WC_Order_Item_Product(PASS_EMPTY, 1, 500.0, 500.0),
    43 => new WC_Order_Item_Product(PASS_GONE, 1, 500.0, 500.0),
    44 => new WC_Order_Item_Product(PASS, 1, 600.0, 600.0),
    45 => new WC_Order_Item_Product(PASS, 1, 500.0, 500.0),
]);
SilkCRM_Order_Sync::run_issue(604);
same(1, noted($partly, 'voucher_amount_out_of_range'), 'kwota spoza zakresu');
same(1, noted($partly, 'nie ma wybranego szablonu'), 'karnet bez szablonu');
same(1, noted($partly, 'pass_template_not_sellable'), 'wycofany szablon');
same(1, noted($partly, 'payment_exceeds_value'), 'cena wyższa niż w szablonie');
same(1, count($state(604)['passes']), 'dobra pozycja wydana mimo odmów obok');
same([], $scheduled, 'trwała odmowa bez ponowienia');

// Zapis dotarł, odpowiedź nie: ponowienie odbiera ten sam karnet.
$lost = new WC_Order(605, [51 => new WC_Order_Item_Product(PASS, 1, 500.0, 500.0)]);
$lost_reply = true;
SilkCRM_Order_Sync::run_issue(605);
$lost_reply = false;
same([['silkcrm_issue', [605, 2]]], $scheduled, 'brak odpowiedzi = ponowienie w kolejce');
same([], $lost->notes, 'brak odpowiedzi bez alarmu');
SilkCRM_Order_Sync::run_issue(605, 2);
same(1, count($state(605)['passes']), 'ponowienie nie wydaje drugiego karnetu');
same(1, noted($lost, 'wydano karnet, liczba wejść: 5'), 'ponowienie kończy zamówienie');

// Strona 502 od pośrednika nie ma kodu Silka, ale to awaria chwilowa, nie odmowa.
$scheduled = [];
$gateway = new WC_Order(612, [121 => new WC_Order_Item_Product(VOUCHER, 1, 100.0, 100.0)]);
$bad_gateway = true;
SilkCRM_Order_Sync::run_issue(612);
$bad_gateway = false;
same([['silkcrm_issue', [612, 2]]], $scheduled, '502 = ponowienie w kolejce');
same([], $gateway->notes, '502 bez alarmu');
SilkCRM_Order_Sync::run_issue(612, 2);
same(1, count($state(612)['vouchers']), 'po 502 powstaje jeden voucher');

// Ta sama pozycja wydana wcześniej innym kluczem idempotencji.
$known = new WC_Order(606, [61 => new WC_Order_Item_Product(PASS, 1, 500.0, 500.0)]);
$live = new SilkCRM\Client(SILK_API_KEY, SILK_SIGNING_SECRET, SILK_API_URL, live: true);
$live->createPass(['external_order_id' => 'B-606', 'external_order_line_id' => '61-0', 'shop' => 'woocommerce', 'template_id' => TEMPLATE, 'paid_cents' => 50000, 'client' => ['phone' => '500100200']], 'inny-klucz');
SilkCRM_Order_Sync::run_issue(606);
same(1, noted($known, 'była już wydana'), 'istniejący karnet przyjęty');
same(1, count($state(606)['passes']), 'istniejący karnet bez dubla');

$scheduled = [];
$offline = true;
$down = new WC_Order(607, [71 => new WC_Order_Item_Product(PASS, 1, 500.0, 500.0)]);
SilkCRM_Order_Sync::run_issue(607, 6);
$offline = false;
same([], $scheduled, 'po szóstej próbie koniec');
same(1, noted($down, 'network_error'), 'ostatnia próba zostawia notatkę');

$revoked = new WC_Order(608, [81 => new WC_Order_Item_Product(VOUCHER, 1, 100.0, 100.0), 82 => new WC_Order_Item_Product(PASS, 1, 500.0, 500.0)]);
next_error('insufficient_scope');
SilkCRM_Order_Sync::run_issue(608);
same($nothing, $state(608), 'zły klucz zatrzymuje całe zamówienie');
same(1, count($revoked->notes), 'zły klucz = jedna notatka');

$nobody = new WC_Order(609, [91 => new WC_Order_Item_Product(PASS, 1, 500.0, 500.0)]);
$nobody->phone = '';
SilkCRM_Order_Sync::run_issue(609);
same(1, noted($nobody, 'client_identity_required'), 'brak kontaktu do klientki');

// Lista szablonów w karcie produktu.
$offline = true;
same([['stary' => 'Zapisany szablon'], 'Nie udało się pobrać szablonów z Silka (network_error).'], SilkCRM_Product_Fields::template_options('stary'), 'brak sieci nie gubi wyboru');
$offline = false;
same([[TEMPLATE => 'Karnet 5 manicure (5 wejść, 500.00 zł)'], null], SilkCRM_Product_Fields::template_options(TEMPLATE), 'szablony z Silka');
$offline = true;
same([[TEMPLATE => 'Karnet 5 manicure (5 wejść, 500.00 zł)'], null], SilkCRM_Product_Fields::template_options(''), 'lista z pamięci podręcznej');
echo "zapis: OK, sprawdzeń: {$checks}\n";
