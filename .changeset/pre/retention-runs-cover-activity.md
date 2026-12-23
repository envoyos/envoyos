---
"@envoyos/protocol": patch
---

`RetentionPolicy` refuses a policy that keeps runs for fewer days than activity, because a tool flow could then repeat an old event.
