# Browser tests

Playwright checks the HTTPS edge, browser sessions, app routes, and Console interactions. [Routing.spec.ts](specs/Routing.spec.ts) also checks the static Auth and Share documents.

Run `pnpm test:browser` at the repository root against a [disposable development stack](../../docs/development/README.md). The tests use the ports in [Origins.ts](fixtures/Origins.ts) and expect fixture apps. The owner journey needs a fresh `TEST_BOOTSTRAP` and changes credentials. Never point it at a personal installation.

[Playwright](playwright.config.ts) keeps failed traces in `research/scratchpad/playwright`. Review traces locally. They can contain session details.

## Reproduce a failure

1. Follow the [CI workflow](../../.github/workflows/ci.yml) to install Chromium, build the sites, start the test stack, and supply its generated HTTPS port. Run `pnpm build:fixtures` again after changing Alpha or Beta.
2. For a routing failure, run `pnpm test:browser Routing.spec.ts`. A failure before the first interaction usually calls for checking the host, response status, and content type first.
3. For a failed sign-in, check the initial credential state in [Identity.spec.ts](specs/Identity.spec.ts). Recreate the disposable stack before repeating enrollment if the first run already registered an owner.

Keep checks that need a browser here. For endpoint decoding or response policy alone, use the [server suites](../server/test/README.md).

The [UI kit checks](specs/UiKit.spec.ts) run independently with `pnpm test:browser UiKit.spec.ts`. Playwright starts a local catalog server on port 4167 for this suite.
