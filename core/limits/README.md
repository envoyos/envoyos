# Service limits

Use [Policy](src/Policy.ts) to calculate a UTC calendar window or check a proposed reservation. Pass one balance for each scope and unit. `settled` excludes `held`. Include uncertain charges in `held`, which `assess` counts against the limit. `unresolved` reports the same charges and does not change the decision.

The service locks its ledger, reads each applicable balance, and records the reservation in one transaction. Use `capacity` for simple ceilings such as upload bytes or simultaneous requests. Only enforced limits block admission. An observed limit can still warn the owner. See [AI budgets](../ai/src/Budgets.ts) for the admission and reporting paths.
