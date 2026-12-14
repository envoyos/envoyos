---
"@envoyos/cli": patch
---

Keep private registry settings available when the generated Dockerfile builds and prunes dependencies. Supply the project registry file with `docker build --secret id=npmrc,src=.npmrc .`.
