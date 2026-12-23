---
"@envoyos/cli": patch
---

`envoyos worker start` keeps running checksums through a brief server outage and retries the claim or heartbeat with a backoff of up to 30 seconds. A refused request (a 4xx other than 401, 408 or 429) now stops the worker instead of retrying every 10 seconds forever.
