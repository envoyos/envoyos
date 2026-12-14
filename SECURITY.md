# Security

## Report a vulnerability privately

Use **Security → Report a vulnerability** on the [upstream repository](https://github.com/envoyos/envoyos/security/advisories/new) if private reporting is enabled. If the form is unavailable, ask a maintainer for a private channel without disclosing the issue. For a fork, check its security policy first.

Keep exploit details, logs, credentials and personal data out of public issues and pull requests. Test only on installations you own or have permission to assess.

Include the affected release or commit, deployment method, affected app, required permissions, expected behavior and observed impact. Provide the smallest reproducible example using synthetic data. Redact tokens, cookies, recovery codes, share links and provider responses.

## Respond to an exposed credential

Revoke or rotate the affected credential at its issuer. End affected sessions, restrict access to exposed artifacts and review the audit log. Preserve relevant evidence privately. If owner access or stored keys may be compromised, follow the [recovery guide](docs/operations/recovery.md) before replacing any key material.

## Assess an independent application

Verify the image digest and publisher fingerprint before granting access. A signed image can still read the data and use the network available to its process. Keep publisher keys, installation credentials and database logins separate. If you suspect an app is compromised, disable it in Console, stop any manually managed replicas and preserve its history. Review the [access and removal procedure](docs/operations/applications.md#review-access) before deleting records.

## Check releases

Verify the publisher key and [installer](docs/operations/publishing.md) before first use. Keep the database, cache and Docker socket private. Back up secrets separately from public artwork. Rehearse a restore before relying on a backup. The project has no published maintenance schedule for older versions.
