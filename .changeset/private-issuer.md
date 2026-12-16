---
"@envoyos/runtime": patch
"@envoyos/protocol": patch
---

Rebuild managed apps to use the host's private issuer route for sessions, services, worker calls and readiness. Standalone apps keep public HTTPS. Private readiness reports include the route and probe duration.
