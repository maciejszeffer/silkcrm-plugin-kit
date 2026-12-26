"""Klient REST API SilkCRM. Zero zależności, Python 3.9+, wyłącznie serwer.

Zapisy są próbą (Silk-Dry-Run: 1), dopóki nie ustawisz live=True. Klucz salonu trafia wyłącznie
na https://app.silkcrm.net, a klucz symulatora wyłącznie na localhost.
"""
from __future__ import annotations

import http.client
import json
import os
import random
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass
from typing import Any, Callable, Mapping

from .errors import SilkApiError, SilkClientError
from .operations import OPERATIONS, Operations
from .signing import is_idempotency_key, new_nonce, sign_request

PRODUCTION_ORIGIN = "https://app.silkcrm.net"
_API_PREFIX = "/api/rest/v1"
_LOOPBACK_HOSTS = {"127.0.0.1", "localhost", "::1"}
_SIMULATOR_KEY_PREFIX = "silk_sim_"
_RETRYABLE_CODES = {"rate_limited", "signature_unavailable", "service_unavailable", "idempotency_in_progress"}


@dataclass(frozen=True)
class SilkResult:
    status: int
    #: Słownik z odpowiedzi JSON; dla pliku PDF bajty (`bytes`).
    data: Any
    #: True = próba: Silk niczego nie zapisał.
    dry_run: bool
    #: True = powtórka wcześniejszej odpowiedzi dla tego samego klucza idempotencji.
    replayed: bool
    key_expires_at: "str | None"


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args: Any, **kwargs: Any) -> None:
        return None


class SilkClient(Operations):
    def __init__(self, api_key: str, signing_secret: str, *, base_url: str = PRODUCTION_ORIGIN, live: bool = False,
                 timeout: float = 30.0, max_attempts: int = 4, max_retry_delay: float = 60.0,
                 sleep: Callable[[float], None] = time.sleep) -> None:
        if not api_key or not signing_secret:
            raise SilkClientError("config_missing_credentials",
                                  "Ustaw SILK_API_KEY i SILK_SIGNING_SECRET w zmiennych środowiskowych.")
        self.origin = _checked_origin(base_url, api_key)
        self.live = live is True
        self.__api_key = api_key
        self.__signing_secret = signing_secret
        self._timeout = timeout  # domyślnie 30 s: pobranie faktury PDF trwa do 20 s
        self._max_attempts = max(1, max_attempts)
        self._max_retry_delay = max_retry_delay
        self._sleep = sleep
        # Symulator na localhost nie może iść przez systemowe proxy; produkcja może.
        handlers: list = [_NoRedirect()]
        if self.origin != PRODUCTION_ORIGIN:
            handlers.append(urllib.request.ProxyHandler({}))
        self._opener = urllib.request.build_opener(*handlers)

    @classmethod
    def from_env(cls, env: "Mapping[str, str] | None" = None, **overrides: Any) -> "SilkClient":
        """SILK_API_KEY, SILK_SIGNING_SECRET, opcjonalnie SILK_API_URL i SILK_LIVE=1."""
        source = os.environ if env is None else env
        options: dict = {"base_url": source.get("SILK_API_URL") or PRODUCTION_ORIGIN,
                         "live": source.get("SILK_LIVE") == "1"}
        options.update(overrides)
        return cls(source.get("SILK_API_KEY", ""), source.get("SILK_SIGNING_SECRET", ""), **options)

    def __repr__(self) -> str:
        return f"<SilkClient origin={self.origin} live={self.live}>"

    def _call(self, operation: str, path: dict, body: "dict | None" = None, query: "dict | None" = None,
              idempotency_key: "str | None" = None) -> SilkResult:
        definition = OPERATIONS[operation]
        full_path = _build_path(definition["path"], definition["query"], path, query or {})
        # Jedna serializacja: podpisujemy dokładnie te bajty, które wychodzą.
        raw = b"" if body is None else json.dumps(body, ensure_ascii=False, separators=(",", ":")).encode()
        headers = {"Accept": "application/pdf, application/json" if definition["binary"] else "application/json",
                   "Authorization": f"Bearer {self.__api_key}",
                   "User-Agent": "silkcrm-plugin-kit-python"}
        if definition["write"]:
            if not is_idempotency_key(idempotency_key):
                raise SilkClientError("idempotency_key_invalid",
                                      "Zapis wymaga klucza idempotencji: 1-255 znaków A-Z a-z 0-9 _ - : .")
            headers["Content-Type"] = "application/json"
            headers["Idempotency-Key"] = str(idempotency_key)
            if not self.live:
                headers["Silk-Dry-Run"] = "1"

        attempt = 1
        while True:
            last = attempt >= self._max_attempts
            try:
                status, response_headers, content = self._send(definition["method"], full_path, headers, raw)
            except (OSError, http.client.HTTPException) as error:
                if last:
                    raise SilkClientError(
                        "network_error",
                        f"Brak odpowiedzi z {self.origin} ({type(error).__name__}). Zapis mógł dotrzeć: "
                        "ponów z tym samym kluczem idempotencji.") from None
                self._sleep(_backoff(attempt))
                attempt += 1
                continue
            if 200 <= status < 300:
                # Nagłówek próby nie wchodzi do podpisu, więc pośrednik może go zgubić. Nie udajemy wtedy, że wszystko gra.
                if definition["write"] and not self.live and response_headers.get("Silk-Dry-Run") != "1":
                    raise SilkClientError("dry_run_not_honored", "Żądanie wyszło jako próba, ale odpowiedź tego nie potwierdza. Zapis mógł powstać naprawdę: sprawdź go w Silku i poszukaj pośrednika, który zmienia nagłówki.")
                if definition["binary"]:
                    return _to_file(status, response_headers, content)
                return _to_result(status, response_headers, content, definition["write"])
            if 300 <= status < 400:
                raise SilkClientError("redirect_refused",
                                      "API odpowiedziało przekierowaniem. Klient nie wysyła klucza pod inny adres.")
            api_error = _to_api_error(status, content)
            retry_after = response_headers.get("Retry-After") or ""
            delay = float(retry_after) if re.fullmatch(r"[0-9]+", retry_after) else _backoff(attempt)
            if last or api_error.code not in _RETRYABLE_CODES or delay > self._max_retry_delay:
                raise api_error
            self._sleep(delay)
            attempt += 1

    def _send(self, method: str, path: str, base: dict, body: bytes) -> tuple:
        timestamp = str(int(time.time()))
        nonce = new_nonce()
        headers = {**base, "Silk-Timestamp": timestamp, "Silk-Nonce": nonce,
                   "Silk-Signature": sign_request(self.__signing_secret, timestamp, nonce, method, path, body)}
        request = urllib.request.Request(self.origin + path, data=body or None, headers=headers, method=method)
        try:
            with self._opener.open(request, timeout=self._timeout) as response:
                return response.status, response.headers, response.read()
        except urllib.error.HTTPError as error:
            with error:
                return error.code, error.headers, error.read()


def _checked_origin(base_url: str, api_key: str) -> str:
    try:
        url = urllib.parse.urlsplit(base_url)
        host, port = url.hostname or "", url.port
    except ValueError:
        raise SilkClientError("config_host_not_allowed", "SILK_API_URL nie jest poprawnym adresem.") from None
    if url.username or url.password or url.path not in ("", "/") or url.query or url.fragment:
        raise SilkClientError("config_host_not_allowed", "SILK_API_URL to sam adres serwera, bez ścieżki i parametrów.")
    loopback = url.scheme == "http" and host in _LOOPBACK_HOSTS
    if not loopback and not (url.scheme == "https" and host == "app.silkcrm.net" and port in (None, 443)):
        raise SilkClientError("config_host_not_allowed",
                              f"Dozwolone adresy to {PRODUCTION_ORIGIN} i symulator na localhost.")
    if api_key.startswith(_SIMULATOR_KEY_PREFIX) != loopback:
        raise SilkClientError("config_key_host_mismatch",
                              "Klucz silk_sim_ działa tylko z symulatorem, a klucz salonu tylko z produkcją.")
    return f"http://{url.netloc}" if loopback else PRODUCTION_ORIGIN


def _build_path(template: str, allowed_query: tuple, path: dict, query: dict) -> str:
    result = template
    for name, value in path.items():
        # „.” i „..” zmieniłyby trasę po normalizacji adresu.
        if not isinstance(value, str) or not value.strip() or value in (".", ".."):
            raise SilkClientError("path_param_invalid", f"Parametr {name} musi być niepustym identyfikatorem.")
        result = result.replace("{" + name + "}", urllib.parse.quote(value, safe=""))
    present = {}
    for name, value in query.items():
        if value is None:
            continue
        if name not in allowed_query:
            raise SilkClientError("query_param_unknown", f"Operacja nie ma parametru {name}.")
        present[name] = str(value)
    suffix = urllib.parse.urlencode(present)
    return f"{_API_PREFIX}{result}" + (f"?{suffix}" if suffix else "")


def _parse_object(content: bytes) -> "dict | None":
    try:
        value = json.loads(content.decode("utf-8", "replace"))
    except ValueError:
        return None
    return value if isinstance(value, dict) else None


def _to_result(status: int, headers: Any, content: bytes, write: bool) -> SilkResult:
    data = _parse_object(content)
    if data is None:
        raise SilkClientError("response_invalid", "Odpowiedź API nie jest obiektem JSON.")
    flag = data.get("dry_run")
    dry_run = flag if isinstance(flag, bool) else write and headers.get("Silk-Dry-Run") == "1"
    return SilkResult(status, data, dry_run, headers.get("Idempotent-Replay") == "true",
                      headers.get("Silk-Key-Expires-At"))


def _to_file(status: int, headers: Any, content: bytes) -> SilkResult:
    # Strona błędu pośrednika z kodem 200 nie może zostać zapisana jako faktura.
    if not (headers.get("Content-Type") or "").lower().startswith("application/pdf"):
        raise SilkClientError("response_invalid", "Odpowiedź API nie jest plikiem PDF.")
    return SilkResult(status, content, False, False, headers.get("Silk-Key-Expires-At"))


def _to_api_error(status: int, content: bytes) -> SilkApiError:
    error = (_parse_object(content) or {}).get("error")
    error = error if isinstance(error, dict) else {}
    details = error.get("details")
    return SilkApiError(status, str(error.get("code") or "unexpected_response"),
                        str(error.get("message") or "API odpowiedziało w nieznanym kształcie."),
                        details if isinstance(details, dict) else {}, error.get("request_id"))


def _backoff(attempt: int) -> float:
    return 0.5 * 2 ** (attempt - 1) + random.random() * 0.25
