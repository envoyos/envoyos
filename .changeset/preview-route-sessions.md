---
"@envoyos/preview": patch
---

`Testing.checkRoutes` opens a page without a `session` as the scenario's starting session, so a guest page no longer turns every later page into a guest page.
