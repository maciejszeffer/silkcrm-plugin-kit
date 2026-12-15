"""Weryfikacja webhooków SilkCRM. Podawaj SUROWE bajty treści, nie sparsowany JSON."""
from __future__ import annotations

import hashlib
import hmac
import json
import re
import time
from datetime import datetime
from typing import Mapping

from .errors import SilkWebhookError


def verify_webhook(secret: str, raw_body: bytes, headers: Mapping[str, str], *, tolerance_seconds: int = 300,
                   now: "float | None" = None) -> tuple:
    """Zwraca (delivery_id, event) albo rzuca SilkWebhookError. Ponowienie ma to samo delivery_id."""
    if not secret:
        raise SilkWebhookError("webhook_secret_missing", "Ustaw SILK_WEBHOOK_SECRET.")
    lowered = {str(name).lower(): value for name, value in headers.items()}
    delivery_id = lowered.get("x-beautycrm-delivery") or ""
    timestamp = lowered.get("x-beautycrm-timestamp") or ""
    signature = lowered.get("x-beautycrm-signature") or ""
    if not delivery_id or not timestamp or not re.fullmatch(r"sha256=[0-9a-f]{64}", signature):
        raise SilkWebhookError("webhook_headers_invalid", "Brakuje nagłówków podpisu albo mają zły format.")
    signed = f"{timestamp}.{delivery_id}.".encode() + raw_body
    expected = "sha256=" + hmac.new(secret.encode(), signed, hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, signature):
        raise SilkWebhookError("webhook_signature_invalid", "Podpis nie zgadza się z treścią.")
    try:
        sent_at = datetime.fromisoformat(timestamp.replace("Z", "+00:00")).timestamp()
    except ValueError:
        sent_at = float("-inf")
    if abs((time.time() if now is None else now) - sent_at) > tolerance_seconds:
        raise SilkWebhookError("webhook_timestamp_expired", "Dostawa jest starsza niż dozwolone okno czasu.")
    try:
        event = json.loads(raw_body)
    except ValueError:
        event = None
    if not isinstance(event, dict) or not isinstance(event.get("type"), str) or not isinstance(event.get("data"), dict):
        raise SilkWebhookError("webhook_payload_invalid", "Treść nie jest zdarzeniem Silka.")
    return delivery_id, event
