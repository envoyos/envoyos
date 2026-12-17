---
"@envoyos/cli": patch
---

Keep Vite in the Docker build stage of new server apps so `pnpm dev --app ../my-app` in the EnvoyOS checkout can reload UI edits. The final image still contains production dependencies only.
