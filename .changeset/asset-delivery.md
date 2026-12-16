---
"@envoyos/runtime": patch
"@envoyos/cli": patch
"@envoyos/protocol": patch
---

Add assetDelivery() to Vite plugins and rebuild before upgrading web(). The runtime verifies public files at startup, supports conditional and range reads and caches fingerprinted assets. New starters include the plugin.
