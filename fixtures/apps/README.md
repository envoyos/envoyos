# Routing fixtures

Alpha calls the API host directly. Beta sends requests through its own `/api` proxy. Both exercise the same contracts so [routing tests](../../apps/e2e/specs/Routing.spec.ts) catch differences in origin checks and path rewrites.

Run `pnpm build:fixtures` at the repository root to rebuild the test sites. Use the [development stack](../../docs/development/README.md) to exercise them over HTTPS. Keep fixture routes and migrations out of production.

## Compare the two paths

Run `pnpm test:browser Routing.spec.ts` on the [browser test stack](../../apps/e2e/README.md). The test reads a record, submits a value, opens request details, and reloads the deep link.

- If Alpha fails alone, check the API origin and the cross-origin response.
- If Beta fails alone, check that the edge removes the proxy prefix before forwarding the request.
- If both fail on refresh, check the generated sites and the static fallback. A missing JavaScript asset should return 404.

Use a disposable workspace for manual checks. Run the same interaction on both sites to separate app behavior from routing differences.
