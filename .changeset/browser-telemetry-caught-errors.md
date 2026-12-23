---
"@envoyos/telemetry-browser": patch
"@envoyos/react-host": patch
"@envoyos/protocol": patch
---

Browser telemetry now reports render errors that an error boundary caught: pass `onCaughtError` from `@envoyos/telemetry-browser/CaughtErrors` to `createRoot`. `install` takes the caught-error queue as a fifth argument and no longer returns `capture`. A hidden page sends every pending event at once, and each batch carries a `dropped` count of the events the page lost.
