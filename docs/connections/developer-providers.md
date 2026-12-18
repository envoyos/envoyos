# Connect GitHub, Cloudflare or Vercel

Use [OAuth](integrations.md#register-provider-clients) when the host has a registered client. For token setup, verify the owner session again, then send `provider`, `label` and `key` to `POST /system/connections/token`. Choose `github`, `cloudflare` or `vercel`. The server selects the API host. Keep the key out of browser storage, command history and logs.

Discover targets before assigning a binding. Choose the returned ID and grant only the operations the app needs. See [provider operations](providers.md) for discovery and approvals. Token permissions still apply. Disconnecting disables local use. Revoke the token with its issuer to stop other clients using it.

## GitHub

Use a [fine-grained personal access token](https://docs.github.com/en/rest/authentication/permissions-required-for-fine-grained-personal-access-tokens) limited to the repositories you want. Discovery needs access to the authenticated user and their repository list. A `repository` binding uses its numeric ID. GitHub documents most routes by owner and repository name. EnvoyOS uses the corresponding `/repositories/{id}` routes to keep a renamed repository pinned. A route that rejects the numeric form fails without retrying by name.

The 31 operations cover metadata, commits, branches, tags, README files, releases, issues, comments, pull requests and Actions. Start with `github.runs.list` using `{"branch":"main","per_page":10}`. Merge requests require the reviewed head SHA. Rerunning a workflow can deploy code or consume paid minutes. Grant those operations separately.

## Cloudflare

Use a [user API token](https://developers.cloudflare.com/api/resources/user/subresources/tokens/methods/verify/) scoped to the required resources. The verification endpoint identifies the token itself. Create a new connection and review grants if rotation changes that ID. Account-owned tokens and global API keys use different authentication flows.

The 22 operations have two target kinds.

- `zone` needs zone listing permission. It supports DNS reads and record changes, Worker routes, DNSSEC status and cache purges. `cloudflare.cache.purgeFiles` accepts up to 30 URLs. A full purge requires its own grant.
- `cloudflareAccount` needs account listing permission. It supports Worker inventory and provisioning R2 buckets, KV namespaces, D1 databases and queues. It does not read stored values.

## Vercel

Use a [Vercel access token](https://vercel.com/docs/rest-api/reference/welcome) with permission to read your user, teams and projects. Discovery visits one team per page and returns a `vercelProject` ID that includes the team when available. Keep that ID intact. EnvoyOS supplies the team and project on requests.

The 16 operations cover deployments, checks, rolling releases, domains, members and project availability. Start with `vercel.deployments.list` using `{"limit":10}`. Restrict promotion, rollback, pause and domain changes to apps that need production controls. Inspect deployment status after acceptance. A successful request can precede completion.

## Pagination and verification

Target discovery returns a cursor. Operation lists use their own input fields such as `page` and `per_page`, or `until` and `limit`. Scheduled reads retrieve one requested page. They do not automatically walk every page for these providers.

The local receiver tests exercise request routing and provider error handling. Before enabling writes, use a test repository, zone or project to verify token permissions and the selected operation. No authenticated live writes were used for development.
