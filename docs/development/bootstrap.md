# Opening a signed-in app

A public document can show branding and a system theme. Keep the response to the credentialed bootstrap request in memory. Send `Cache-Control: private, no-store` even on failure.

```text
public frame → validating → verified actor + installation + revision → navigation
                   │                                                     ↓
                   │                                    useful action → optional panels
                   ├─ 401 → signed out (Home offers a local desktop)
                   ├─ 403 → access refused
                   ├─ incompatible version → reload
                   └─ outage → retry → validating

actor or grant changed → discard registry → public frame → validating
```

Use `bootstrapSchema` from `@envoyos/sdk/Session` with a small product schema. The response carries version 1, the actor, CSRF proof, installation identity, grants, grant revision, display revision and values. The optional summary must fit in 8 KiB of encoded JSON. Keep provider calls off this path. Recheck authorization on every operation.

Home and Console read their own settings inside the session transaction. Home's pending edits are scoped to the verified owner. A conflict retries only the edited keys against the latest revision. The server rejects a write carrying a different session's proof.
