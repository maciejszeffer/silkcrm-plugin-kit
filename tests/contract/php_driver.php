<?php
// Te same przypadki co typescript.test.ts. Uruchamia go tests/contract/other-languages.test.ts.
declare(strict_types=1);

require __DIR__ . '/../../clients/php/silkcrm.php';

use SilkCRM\{Client, Signing, SilkApiException, SilkClientException, SilkWebhookException, Webhook};

$root = dirname(__DIR__, 2);
$cases = json_decode(file_get_contents("{$root}/tests/contract/cases.json"), true, 512, JSON_THROW_ON_ERROR);
$vector = json_decode(file_get_contents("{$root}/spec/signing-vector.json"), true, 512, JSON_THROW_ON_ERROR);
$url = getenv('SIMULATOR_URL');
$count = 0;

function check(bool $condition, string $name, mixed $got = null): void
{
    global $count;
    $count++;
    if (!$condition) {
        fwrite(STDERR, "{$name}: " . json_encode($got, JSON_UNESCAPED_UNICODE) . "\n");
        exit(1);
    }
}

function codeOf(callable $function): ?string
{
    try {
        $function();
    } catch (SilkClientException | SilkWebhookException $error) {
        return $error->errorCode;
    }
    return null;
}

function at(mixed $value, string $path): mixed
{
    foreach (explode('.', $path) as $key) {
        $value = $value[$key];
    }
    return $value;
}

$sign = static fn (string $body): string => Signing::sign($vector['signing_secret'], $vector['timestamp'], $vector['nonce'], $vector['method'], $vector['path'], $body);
check($sign($vector['body']) === 'v1=' . $vector['signature_hex'], 'wektor');
check($sign($vector['body'] . ' ') !== 'v1=' . $vector['signature_hex'], 'wektor, inna treść');
foreach ($cases['idempotencyKeys'] as $item) {
    check(Signing::idempotencyKeyFrom(...$item['parts']) === $item['expected'], 'klucz', $item['parts']);
}
foreach ($cases['config'] as $item) {
    $got = codeOf(static fn () => new Client($item['apiKey'], 's', $item['baseUrl']));
    check($got === $item['error'], $item['name'], $got);
}
foreach ($cases['webhooks']['cases'] as $item) {
    $got = codeOf(static fn () => Webhook::verify($cases['webhooks']['secret'], $item['body'], $item['headers'], 300, (float) $item['now']));
    check($got === $item['error'], $item['name'], $got);
}
$bezPotwierdzenia = new Client('silk_live_x', 's', transport: static fn (): array => ['status' => 201, 'headers' => [], 'body' => '{"id":"v1"}']);
$nieplik = new Client('silk_live_x', 's', transport: static fn (): array => ['status' => 200, 'headers' => ['Content-Type' => 'text/html'], 'body' => '<html>']);
$got = codeOf(static fn () => $nieplik->getBillingInvoicePdf('f1'));
check($got === 'response_invalid', 'strona zamiast pliku PDF', $got);
$got = codeOf(static fn () => $bezPotwierdzenia->voidVoucher('v1', ['external_order_id' => '1'], 'k1'));
check($got === 'dry_run_not_honored', 'próba bez potwierdzenia', $got);
check(!str_contains(print_r(new Client('silk_live_tajny', 'silk_sig_tajny'), true), 'tajny'), 'print_r');

$saved = [];
$fill = static function (mixed $value) use (&$fill, &$saved): mixed {
    if (is_string($value) && str_starts_with($value, '$')) {
        return $saved[substr($value, 1)];
    }
    return is_array($value) ? array_map($fill, $value) : $value;
};
foreach ($cases['calls'] as $item) {
    if (isset($item['forceError'])) {
        file_get_contents("{$url}/__sim/next-error", false, stream_context_create(['http' => ['method' => 'POST', 'header' => 'Content-Type: application/json', 'content' => json_encode($item['forceError'])]]));
    }
    $sleeps = 0;
    $role = $item['credentials'] ?? 'shop';
    $client = new Client("silk_sim_{$role}", "silk_sim_sig_{$role}", $url, $item['live'] ?? false, sleep: static function () use (&$sleeps): void {
        $sleeps++;
    });
    $args = $fill($item['path'] ?? []);
    if (isset($item['body'])) {
        array_push($args, $fill($item['body']), $item['key']);
    } elseif (isset($item['query'])) {
        $args[] = $item['query'];
    }
    $expect = $item['expect'];
    $result = $got = null;
    $details = [];
    try {
        $result = $client->{$item['operation']}(...$args);
    } catch (SilkApiException $error) {
        $got = ['apiError', $error->errorCode];
        $details = $error->details;
    } catch (SilkClientException $error) {
        $got = ['clientError', $error->errorCode];
    }
    $wanted = isset($expect['apiError']) ? ['apiError', $expect['apiError']] : (isset($expect['clientError']) ? ['clientError', $expect['clientError']] : null);
    check($got === $wanted, $item['name'], $got);
    foreach ($expect['details'] ?? [] as $path => $value) {
        check(at($details, $path) === $value, "{$item['name']}: {$path}", $details);
    }
    if (isset($expect['sleeps'])) {
        check($sleeps === $expect['sleeps'], "{$item['name']}: przerwy", $sleeps);
    }
    if ($result === null) {
        continue;
    }
    check($result->status === $expect['status'], $item['name'], $result->status);
    foreach (['dryRun', 'replayed'] as $field) {
        if (isset($expect[$field])) {
            check($result->$field === $expect[$field], "{$item['name']}: {$field}");
        }
    }
    if (isset($expect['sha256'])) {
        check(hash('sha256', $result->data) === $expect['sha256'], "{$item['name']}: plik");
    }
    foreach ($expect['data'] ?? [] as $path => $value) {
        check(at($result->data, $path) === $fill($value), "{$item['name']}: {$path}", $result->data);
    }
    foreach ($item['save'] ?? [] as $name => $path) {
        $saved[$name] = at($result->data, $path);
    }
}
echo "php: {$count} sprawdzeń\n";
