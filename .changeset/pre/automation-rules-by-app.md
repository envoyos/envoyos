---
"@envoyos/protocol": patch
"@envoyos/sdk": patch
---

Automation rules name apps by manifest id and steps by id, and event deliveries keep the provider's revision.

- `Automation.Rule.source` and an `operation` step's `app` are manifest ids, not installation ids. Saving a rule pins each app's publisher, so a reinstall keeps the rule and another publisher's app with the same id never matches it.
- Every step has an `id`. A later step reads an earlier step's output as `<id>.<field>`, so reordering steps keeps what each reference names.
- An `approval` step notifies the owner. Its window bounds when the rest of the rule may start.
- An event delivery's `resource.revision` is the revision the provider published. Deliveries can arrive in any order and more than once, so deduplicate by `event`.
