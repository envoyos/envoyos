---
"@envoyos/cli": minor
---

Signed app releases now carry a descriptor `format` and an `issued` time, and verify over canonical JSON, so key order no longer matters. Sign your app again with `envoyos app release`: releases signed by an earlier beta no longer verify.
