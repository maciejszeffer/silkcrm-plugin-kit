from __future__ import annotations


class SilkClientError(Exception):
    """Błąd po stronie wtyczki: zła konfiguracja albo wywołanie, które nie powinno wyjść w sieć."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


class SilkApiError(Exception):
    """Odmowa z API. Rozgałęziaj kod po `code`, nie po treści komunikatu."""

    def __init__(self, status: int, code: str, message: str, details: dict | None = None,
                 request_id: str | None = None) -> None:
        super().__init__(f"{code} (HTTP {status}): {message}")
        self.status = status
        self.code = code
        self.details = details or {}
        self.request_id = request_id


class SilkWebhookError(Exception):
    """Dostawa webhooka, której nie wolno obsłużyć. Odpowiedz 401 i nie czytaj treści."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code
