---
"@envoyos/sdk": patch
---

Apps receive files over a `files` link they declare with `uses[].files`, and adopt an intent's file by intent id instead of a token.

Affected: `@envoyos/sdk/Manifest#Manifest`, `@envoyos/sdk/Operations#Use`, `@envoyos/sdk/Storage#Adoption`, `@envoyos/sdk/Intents#Delivery`.
