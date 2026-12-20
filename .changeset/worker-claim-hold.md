---
"@envoyos/runtime": patch
---

Wait for the server's worker claim hold. Core keeps an empty claim open for up to `WORKER_CLAIM_HOLD_MS`, 240 seconds by default, and sends a space every 20 seconds while it waits. The runtime reads the hold from the reply and gives up 30 seconds after it. Rebuild apps with this runtime when you update Core.
