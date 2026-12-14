# Call a provider operation

Choose an operation, then bind it to an account and resource. Apps supply the binding and operation name. The server holds the credentials and fixes the HTTP method, host and route.

See [developer accounts](developer-providers.md) for GitHub, Cloudflare and Vercel. See [Resend and Anthropic](communication-providers.md) for their account checks.

## Find an operation

1. Search `GET /system/integrations/operations` as the owner. Apps use `GET /<app>/integrations/:id/operations` for their binding.
2. Append `/:name` to either path for the JSON input and output schemas. Check the target kind, scope alternatives, pagination and approval requirement in the search result.
3. Submit only the input fields described by the operation. Use an empty object for an operation without arguments. Reuse the returned cursor with the same binding, operation and filters for the next page.

Grant as few operations as possible. A read can expose private mail or an entire analytics project. Writes, publication and deletion require approval. If a write returns `Unknown`, inspect the remote resource before retrying. The provider may have applied the change before the response failed.

## Google

The catalogue covers 90 operations across Gmail, Drive, Calendar, Tasks, Contacts, Docs, Sheets, Slides and YouTube. Enable the corresponding APIs in the Google Cloud project. Each operation lists alternative OAuth scopes. One match suffices, subject to the Google account's access to the resource.

| Binding target                            | Discovery and reach                                                                                                               |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `account`                                 | The signed-in account, identified as `me`. Includes Gmail, contacts, YouTube and account-wide listing or creation.                |
| `calendar`                                | Choose a calendar from the account's calendar list. Event operations stay on that calendar.                                       |
| `tasklist`                                | Choose a list from Google Tasks.                                                                                                  |
| `file`                                    | Choose a Drive file the app can access for the selected operations.                                                               |
| `document`, `spreadsheet`, `presentation` | Drive lists files by MIME type. Discovery needs permission to list Drive metadata in addition to the relevant editor permissions. |

Drive lists metadata for files the account can see. Console shows only the operations supported by the account scopes and selected file. With [`drive.file`](https://developers.google.com/workspace/drive/api/guides/api-specific-auth), the app can edit only files Google marks as [opened or created by that app](https://developers.google.com/workspace/drive/api/reference/rest/v3/files#File). Refresh target discovery after upgrading or changing file access. Existing full Drive or editor permissions still work for operations that accept them. Google also checks the user's own file permissions.

For a spreadsheet, grant a values operation when the app only edits cells. Values use `RAW` by default. Choose `USER_ENTERED` only when Google should interpret formulas and dates. The three editors also accept native `batchUpdate` requests for a single bound file. These batches can delete content, so the platform classifies them as destructive. Review every request in a batch.

## PostHog

Connect a personal API key to `https://us.posthog.com` or `https://eu.posthog.com`. For self-hosted instances, set `POSTHOG_ORIGINS` on the server to a comma-separated list of trusted HTTPS origins without paths or trailing slashes. These hosts receive bearer credentials.

Allow `user:read` for identity, `project:read` for discovery and the scopes for the operations you intend to grant. PostHog enforces key permissions. Choose a numeric project ID from the account's organizations.

The 67 operations include dashboards, insights, feature flags, annotations, cohorts, experiments, surveys, persons, datasets and warehouse metadata. The events collection describes event definitions. For event counts and traffic reports, start with `posthog.analytics.summary`, `topEvents`, `pages` or `referrers`. Grant `posthog.analytics.query` separately only if the app needs arbitrary HogQL reads over the project.

## Transport and development

Each call accepts a JSON response up to 4 MiB and times out after 12 seconds. Redirects are disabled. Pagination extracts a Google page token or PostHog offset and builds a fresh request against the pinned host. Binary transfers and arbitrary HTTP routes are outside the catalogue.

Use fake credentials for local tests. Set both `FIXTURES=true` and `PROVIDER_FIXTURE_ORIGIN=http://127.0.0.1:PORT` with an explicit port. This redirects Google provider traffic to the receiver. PostHog fixture accounts must use that exact origin.

To add an operation, check the [Google API Discovery documents](https://developers.google.com/discovery/v1/using) or [PostHog OpenAPI schema](https://us.posthog.com/api/schema/?format=json). Define the target, permissions, risk, schemas and request in the provider module. Exercise the route against a local receiver with `pnpm exec vitest run apps/server/test/integration/Providers.test.ts`.
