---
"@envoyos/runtime": patch
---

`Server.server` now caps request bodies at 8 MiB (`Server.maxBodySize`) and answers `413` above it, and gives clients 30 seconds for headers and 2 minutes for the whole request. Provide `HttpIncomingMessage.MaxBodySize` around a route that needs another limit.
