# Opening a signed-in app

A public document can show branding and a system theme. Keep the response to the credentialed bootstrap request in memory. Send `Cache-Control: private, no-store` even on failure.

```text
public frame → validating → verified actor + installation + revision → navigation
                   │                                                     ↓
                   │                                    useful action → optional panels
                   ├─ 401 → signed out (Home checks for owner enrollment)
                   ├─ 403 → access refused
                   ├─ incompatible version → reload
                   └─ outage → retry (Home checks for owner enrollment on first load)

actor or grant changed → discard registry → public frame → validating
```

Use `bootstrapSchema` from `@envoyos/sdk/Session` with a small product schema. The response carries version 1, the actor, CSRF proof, installation identity, grants, grant revision, display revision and values. The optional summary must fit in 8 KiB of encoded JSON. Keep provider calls off this path. Recheck authorization on every operation.

On a 401 or initial outage Home and Console check their own `/public/owner.json`. Pending setup opens Home’s `/auth?setup`. Console sets `destination=console` to return after enrollment. After setup, signed-out Home can open the local desktop. Console requires owner sign-in.

Home and Console read their own settings inside the session transaction. Home scopes its pending edits to the verified person. A conflict retries only the edited keys against the latest revision. The server rejects a write carrying a different session's proof.

## Guest Home

Open a direct invitation at `/auth#claim=<invitation>`. The page removes the fragment, then offers a new passkey or verification with an existing guest passkey. Confirm the guest ID privately with the owner. A guest may sign in before approval. Their launcher stays empty until a grant takes effect.

Only the Home callback accepts a guest for the system cookie. Core sends the approved launcher entries in `guestApps` and the guest’s own `ui.home` display settings. The owner activity feed, Console and other system preferences remain inaccessible. Guest Home checks again when visible and every 15 seconds while open. It hides links when offline. Each app still checks the current grant when opened.
