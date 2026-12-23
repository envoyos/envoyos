---
"@envoyos/react": minor
---

New `@envoyos/react/References` resolves references in the browser. `make(resolve)` builds one keyed atom per reference, and lookups made within 10 ms share a request of up to 50 references. `useReference(atoms, reference)` returns a `ReferenceView`: `loading`, the resolution's state with its title, app, icon, link and stale mark, or `unavailable` when the request failed. `appResolve({ baseUrl, csrf })` resolves through the app's own backend at `/api/envoyos/references/resolve`, which `@envoyos/runtime/References` serves. Render the view with `ReferenceChip` from `@envoyos/ui/reference-chip`.
