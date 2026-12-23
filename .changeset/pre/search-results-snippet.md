---
"@envoyos/api": patch
---

Owner search results no longer carry `count`, which only repeated the page length, each snippet shows the text around the first matched word, and `POST /system/search/models/retry` embeds a model's failed documents again.
