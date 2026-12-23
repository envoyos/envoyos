---
"@envoyos/protocol": patch
"@envoyos/api": patch
---

A webhook signing key in `WebhookRegistration` and the webhook rotate payload now decodes to a `Redacted` value (`RedactedSigningKey`), so a logged or traced request never shows it. Wrap the key with `Redacted.make` when you build one.
