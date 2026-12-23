---
"@envoyos/api": patch
"@envoyos/protocol": patch
---

Add `POST /<app>/notifications/push/renew` and its `PushRenewal` payload, so a service worker can move its push channel to a replaced subscription by proving the old one.
