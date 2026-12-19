---
"@envoyos/sdk": minor
---

Add `@envoyos/sdk/Errors` with one typed class per HTTP failure, each carrying its status and an optional `requestId`. The session endpoint now declares these classes, and `Session.Actor` names the signed-in actor. Add `Identifiers.Uuid` and `Intelligence.Constraint`.
