---
"@envoyos/api": minor
---

Add the `HomeOrigin` annotation, which marks the endpoints Home calls on the API host. Core builds Home's CORS allowlist from it, so Home's push enrolment, notification channels and browser telemetry now reach Core.
