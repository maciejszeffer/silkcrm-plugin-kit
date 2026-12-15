"""Podpis żądań REST API według https://silkcrm.net/api („Podpis żądań”)."""
from __future__ import annotations

import hashlib
import hmac
import re
import secrets

_IDEMPOTENCY_KEY = re.compile(r"[A-Za-z0-9_\-:.]{1,255}")


def signature_payload(timestamp: str, nonce: str, method: str, path: str, body: bytes) -> str:
    """Sześć wierszy rozdzielonych znakiem nowej linii, bez niego na końcu."""
    return "\n".join(["v1", timestamp, nonce, method.upper(), path, hashlib.sha256(body).hexdigest()])


def sign_request(secret: str, timestamp: str, nonce: str, method: str, path: str, body: bytes) -> str:
    payload = signature_payload(timestamp, nonce, method, path, body)
    return "v1=" + hmac.new(secret.encode(), payload.encode(), hashlib.sha256).hexdigest()


def new_nonce() -> str:
    """Nowy przy każdym wysłaniu, także przy ponowieniu."""
    return secrets.token_hex(16)


def is_idempotency_key(value: object) -> bool:
    return isinstance(value, str) and _IDEMPOTENCY_KEY.fullmatch(value) is not None


def idempotency_key_from(*parts: object) -> str:
    """Te same części dają zawsze ten sam klucz, taki sam jak w klientach TypeScript i PHP."""
    source = ":".join(str(part) for part in parts)
    safe = re.sub(r"[^A-Za-z0-9_\-:.]", "-", source)
    if safe == source and is_idempotency_key(safe):
        return safe
    return f"{safe[:200]}.{hashlib.sha256(source.encode()).hexdigest()[:16]}"
