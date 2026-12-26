"""Te same przypadki co typescript.test.ts. Uruchamia go tests/contract/other-languages.test.ts."""
import hashlib
import json
import os
import re
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "clients" / "python"))
from silkcrm import (SilkApiError, SilkClient, SilkClientError, SilkWebhookError,  # noqa: E402
                     idempotency_key_from, sign_request, verify_webhook)

cases = json.loads((ROOT / "tests/contract/cases.json").read_text("utf-8"))
vector = json.loads((ROOT / "spec/signing-vector.json").read_text("utf-8"))
url = os.environ["SIMULATOR_URL"]
count = 0


def check(condition, name, got=None):
    global count
    count += 1
    if not condition:
        raise AssertionError(f"{name}: {got!r}")


def code_of(function, kind):
    try:
        function()
    except kind as error:
        return error.code
    return None


def at(value, path):
    for key in path.split("."):
        value = value[int(key)] if isinstance(value, list) else value[key]
    return value


signed = [vector[key] for key in ("signing_secret", "timestamp", "nonce", "method", "path")]
check(sign_request(*signed, vector["body"].encode()) == "v1=" + vector["signature_hex"], "wektor")
check(sign_request(*signed, b'{"x":1} ') != "v1=" + vector["signature_hex"], "wektor, inna treść")
for item in cases["idempotencyKeys"]:
    check(idempotency_key_from(*item["parts"]) == item["expected"], "klucz", item["parts"])
for item in cases["config"]:
    got = code_of(lambda: SilkClient(item["apiKey"], "s", base_url=item["baseUrl"]), SilkClientError)
    check(got == item["error"], item["name"], got)
hooks = cases["webhooks"]
for item in hooks["cases"]:
    got = code_of(lambda: verify_webhook(hooks["secret"], item["body"].encode(), item["headers"], now=item["now"]), SilkWebhookError)
    check(got == item["error"], item["name"], got)
fake = SilkClient("silk_live_x", "s")
fake._send = lambda *_args: (201, {}, b'{"id": "v1"}')
got = code_of(lambda: fake.void_voucher("v1", {"external_order_id": "1"}, idempotency_key="k1"), SilkClientError)
check(got == "dry_run_not_honored", "próba bez potwierdzenia", got)
fake._send = lambda *_args: (200, {"Content-Type": "text/html"}, b"<html>")
got = code_of(lambda: fake.get_billing_invoice_pdf("f1"), SilkClientError)
check(got == "response_invalid", "strona zamiast pliku PDF", got)
check("tajny" not in repr(SilkClient("silk_live_tajny", "silk_sig_tajny")), "repr")

saved = {}


def fill(value):
    if isinstance(value, str) and value.startswith("$"):
        return saved[value[1:]]
    if isinstance(value, list):
        return [fill(item) for item in value]
    return {key: fill(item) for key, item in value.items()} if isinstance(value, dict) else value


for item in cases["calls"]:
    if "forceError" in item:
        urllib.request.urlopen(urllib.request.Request(f"{url}/__sim/next-error", json.dumps(item["forceError"]).encode())).close()
    sleeps = []
    role = item.get("credentials", "shop")
    client = SilkClient(f"silk_sim_{role}", f"silk_sim_sig_{role}", base_url=url, live=item.get("live", False), sleep=sleeps.append)
    method = getattr(client, re.sub("[A-Z]", lambda letter: "_" + letter.group().lower(), item["operation"]))
    expect, result, got, details = item["expect"], None, None, {}
    try:
        if "body" in item:
            result = method(*fill(item.get("path", [])), fill(item["body"]), idempotency_key=item["key"])
        else:
            result = method(*fill(item.get("path", [])), **item.get("query", {}))
    except SilkApiError as error:
        got, details = ("apiError", error.code), error.details
    except SilkClientError as error:
        got = ("clientError", error.code)
    wanted = next(((kind, expect[kind]) for kind in ("apiError", "clientError") if kind in expect), None)
    check(got == wanted, item["name"], got)
    for path, value in expect.get("details", {}).items():
        check(at(details, path) == value, f"{item['name']}: {path}", details)
    if "sleeps" in expect:
        check(len(sleeps) == expect["sleeps"], item["name"] + ": przerwy", sleeps)
    if result is None:
        continue
    check(result.status == expect["status"], item["name"], result.status)
    for field, attribute in (("dryRun", "dry_run"), ("replayed", "replayed")):
        if field in expect:
            check(getattr(result, attribute) == expect[field], f"{item['name']}: {field}", result)
    if "sha256" in expect:
        check(hashlib.sha256(result.data).hexdigest() == expect["sha256"], item["name"] + ": plik")
    for path, value in expect.get("data", {}).items():
        check(at(result.data, path) == fill(value), f"{item['name']}: {path}", result.data)
    for name, path in item.get("save", {}).items():
        saved[name] = at(result.data, path)
print(f"python: {count} sprawdzeń")
