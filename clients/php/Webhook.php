<?php
declare(strict_types=1);

namespace SilkCRM;

/** Weryfikacja webhooków SilkCRM. Podawaj SUROWĄ treść (`php://input`), nie złożony na nowo JSON. */
final class Webhook
{
    /**
     * Ponowienie tej samej dostawy ma to samo `deliveryId`: zapisz je razem ze zdarzeniem i pomijaj powtórki.
     *
     * @param array<string, string> $headers
     * @return array{deliveryId: string, event: array}
     */
    public static function verify(#[\SensitiveParameter] string $secret, string $rawBody, array $headers, int $toleranceSeconds = 300, ?float $now = null): array
    {
        if ($secret === '') {
            throw new SilkWebhookException('webhook_secret_missing', 'Ustaw SILK_WEBHOOK_SECRET.');
        }
        $lowered = array_change_key_case($headers, CASE_LOWER);
        $deliveryId = (string) ($lowered['x-beautycrm-delivery'] ?? '');
        $timestamp = (string) ($lowered['x-beautycrm-timestamp'] ?? '');
        $signature = (string) ($lowered['x-beautycrm-signature'] ?? '');
        if ($deliveryId === '' || $timestamp === '' || preg_match('/\Asha256=[0-9a-f]{64}\z/', $signature) !== 1) {
            throw new SilkWebhookException('webhook_headers_invalid', 'Brakuje nagłówków podpisu albo mają zły format.');
        }
        $expected = 'sha256=' . hash_hmac('sha256', "{$timestamp}.{$deliveryId}.{$rawBody}", $secret);
        if (!hash_equals($expected, $signature)) {
            throw new SilkWebhookException('webhook_signature_invalid', 'Podpis nie zgadza się z treścią.');
        }
        $sentAt = strtotime($timestamp);
        if ($sentAt === false || abs(($now ?? microtime(true)) - $sentAt) > $toleranceSeconds) {
            throw new SilkWebhookException('webhook_timestamp_expired', 'Dostawa jest starsza niż dozwolone okno czasu.');
        }
        $event = json_decode($rawBody, true);
        if (!is_array($event) || !is_string($event['type'] ?? null) || !is_array($event['data'] ?? null)) {
            throw new SilkWebhookException('webhook_payload_invalid', 'Treść nie jest zdarzeniem Silka.');
        }
        return ['deliveryId' => $deliveryId, 'event' => $event];
    }
}
