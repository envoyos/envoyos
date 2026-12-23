---
"@envoyos/runtime": minor
---

Apps can now work with other installed apps through Core, each under a link the owner granted.

- `@envoyos/runtime/Apps` calls another app's provided operations as the request's owner. `Apps.call` starts a call, or joins the run an earlier call with the same `key` started, and waits up to 25 seconds (`maximumWaitMs`). `inspect` reads the run and `cancel` asks the provider to stop it. Provide `Apps.layer` over the installed session. The app must declare `apps.call`.
- `Worker.call` makes the same call from a job, under the run's lease. Reuse `key` across attempts so a retried run joins its earlier call.
- `@envoyos/runtime/Intents` adds `create`, which makes an intent for the signed-in owner and returns where to send the owner's browser in Home.
- `Storage.handoff` hands one file version to another app as a one-use token, valid for ten minutes. The recipient calls `Storage.adopt` with it.
- `@envoyos/runtime/References` answers and asks for reference resolution. Mount `resolver` for Core's signed batch for the app's own records. `resolve` resolves up to 50 references for the signed-in person. `routes` serves `POST /api/envoyos/references/resolve` to the app's frontend behind `protect`.
- `Sharing.publishDocument`, `listDocuments` and `revokeDocument` share one revision of a record as a document. `documentResolver` answers Core's signed request for one shared record.
- `Search.query` searches the kinds the owner granted, `Search.backlinks` reads links to a record, and `Events.read` reads one page of granted app events.
