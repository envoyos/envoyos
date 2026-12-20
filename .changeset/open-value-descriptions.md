---
"@envoyos/sdk": patch
"@envoyos/protocol": patch
"@envoyos/api": patch
---

Every HTTP endpoint now has an OpenAPI summary. Each value the contract leaves open, such as a JSON Schema document, a tool's arguments, structured model output, operation input or application display values, carries a description that says why, so `/openapi.json` explains it. Decoding is unchanged.
