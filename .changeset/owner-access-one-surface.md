---
"@envoyos/api": minor
---

Owner access changes now live in one place: `identityOwner` keeps only recovery codes and pairing review on Home, and the new `accessManagement` group serves passkeys, sessions, device tokens, vault rotation, invitations and owner shares under `/system/access`.

Removed: the `identityOwner` endpoints `sessions`, `audit`, `passkeys`, `vault`, `shares`, `uploads`, `devices`, `invitations`, `share-create`, `share-revoke`, `passkey-remove`, `vault-rotate`, `terminate`, `vault-resume`, `binding-revoke`, `rotate`, `revoke`, `invite`, `email-invite`, `confirm`, `cancel`, `reset` and `disable`. Use the `dashboard` access endpoints, `/system/bindings/:id/revoke`, `/system/recovery/credentials/resume` or `accessManagement` instead.
