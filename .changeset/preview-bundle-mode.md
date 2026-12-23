---
"@envoyos/preview": minor
---

`previewBundle` now leaves the preview out of `production` builds, so a release ships no `assets/preview-*` files. Build with `vite build --mode preview` (or any mode but `production`) to include it. Without it, the page's import of the preview entry fails with an error that names the missing mode.
