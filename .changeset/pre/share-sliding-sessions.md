---
"@envoyos/protocol": patch
---

Share sessions now stay open while the recipient uses the link: each request extends the session by 15 minutes, up to 12 hours and never past the link's expiry. An access check returns the session's new end as `expiresAt`.
