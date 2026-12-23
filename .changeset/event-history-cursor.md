---
"@envoyos/api": patch
---

The event history and Home activity `next` cursors are now opaque positions instead of event IDs, so paging keeps working after retention deletes the event a page ended on. Pass `next` back unchanged as `before` or `cursor`.
