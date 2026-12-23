---
"@envoyos/runtime": patch
"@envoyos/sdk": patch
"@envoyos/protocol": patch
---

Core now signs decisions, document requests and reference requests with a proof key derived from the app credential (`proofKeyDomain` in `@envoyos/sdk/Installation`) instead of the credential digest it stores, so a copy of Core's database can no longer sign them. Update `@envoyos/runtime` and redeploy each app so Core enrolls it again. App restores send the derived key as `proofKey`.
