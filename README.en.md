# SilkCRM plugin kit

Build your own integration with [SilkCRM](https://silkcrm.net), a CRM for beauty salons in Poland, with Codex or Claude Code. The kit contains API clients (TypeScript, PHP, Python), a local simulator, templates and rules for coding agents. The full documentation is in [Polish](README.md), because the API is used by Polish salons; identifiers and code are in English.

- Writes are dry runs until you set `SILK_LIVE=1`.
- The salon's key is only ever sent to `https://app.silkcrm.net`.
- Every request is signed (HMAC-SHA256), and every write needs an idempotency key.

Requires Node 22.18 or newer. API reference: [silkcrm.net/api](https://silkcrm.net/api). Security reports: [SECURITY.md](SECURITY.md).
