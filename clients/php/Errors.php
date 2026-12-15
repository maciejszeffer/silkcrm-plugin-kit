<?php
declare(strict_types=1);

namespace SilkCRM;

/** Błąd po stronie wtyczki: zła konfiguracja albo wywołanie, które nie powinno wyjść w sieć. */
final class SilkClientException extends \RuntimeException
{
    public function __construct(public readonly string $errorCode, string $message)
    {
        parent::__construct($message);
    }
}

/** Odmowa z API. Rozgałęziaj kod po `errorCode`, nie po treści komunikatu. */
final class SilkApiException extends \RuntimeException
{
    public function __construct(
        public readonly int $status,
        public readonly string $errorCode,
        string $message,
        public readonly array $details = [],
        public readonly ?string $requestId = null,
    ) {
        parent::__construct("{$errorCode} (HTTP {$status}): {$message}");
    }
}

/** Dostawa webhooka, której nie wolno obsłużyć. Odpowiedz 401 i nie czytaj treści. */
final class SilkWebhookException extends \RuntimeException
{
    public function __construct(public readonly string $errorCode, string $message)
    {
        parent::__construct($message);
    }
}

/** Transport zgłasza nim brak odpowiedzi. Klient ponawia takie wysłanie. */
final class SilkNetworkException extends \RuntimeException
{
}
