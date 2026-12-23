---
"@envoyos/runtime": patch
---

The job outbox delivers an intent enqueued in the same process at once, and an idle app now polls its outbox once a minute instead of every 5 seconds.
