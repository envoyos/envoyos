---
"@envoyos/runtime": patch
---

Share one watch to Core per process, and give jobs and subscribers the calls they were missing.

- `installed` returns `signals`. Pass them to `Devices.make(manifest, signals)` or `Devices.layer(manifest, signals)`, which no longer open a second watch.
- `failureStatus` is exported from `@envoyos/runtime/Installed`. It maps each installed session failure to its HTTP status.
- `Events.catchUp` reads every waiting page of events from a stored cursor. Call it when a subscriber resumes.
- A job can now index and query search, read backlinks and events, read notification preferences and resolve references.
- `Storage.read`, `remove`, `readPart`, `download`, `preview`, `handoff` and `readStream` take the file's `ObjectId`. `background` takes the owner's `PrincipalId`.

Affected: `@envoyos/runtime/Devices#make`, `@envoyos/runtime/Devices#layer`, `@envoyos/runtime/Installed#installed`, `@envoyos/runtime/Storage#read`, `@envoyos/runtime/Storage#readStream`.
