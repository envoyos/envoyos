---
"@envoyos/sdk": patch
"@envoyos/client": patch
---

`credentials` now also lives in `@envoyos/sdk/Credentials`, which holds no API definition, so a page that only sends requests no longer loads `HttpApiClient`. Home's landing is about 7 KB smaller.
