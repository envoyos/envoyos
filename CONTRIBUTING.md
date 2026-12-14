# Contributing

Start with a small change you can demonstrate. For a feature that changes a public API, stored data or the deployment process, describe the use case and upgrade path before implementation. Send sensitive findings through [private reporting](SECURITY.md).

## Prepare the checkout

Use the Node version in [.node-version](.node-version) and the pnpm version in [package.json](package.json). Run `pnpm install --frozen-lockfile`. If install scripts were disabled, run `pnpm run prepare` to install Git hooks and the compiler patch.

Use the [preview commands](README.md#preview-the-apps) for UI work. Follow [local development](docs/development/README.md) for the Docker stack. Keep credentials, personal data and generated builds out of Git.

## Review a browser change

Open the affected page directly, reload it and return through browser history. Check both themes at 360, 768 and 1440 pixels. Repeat with reduced motion and 200% zoom. Use Tab, arrows, Enter and Escape without a pointer. Check the focused control after dismissal and how long names wrap. Try an empty result, an unavailable service and a failed save. Follow the [UI interaction rules](packages/ui/README.md#interaction-rules).

Use synthetic records in screenshots. For a change to sign-in, sharing or persistence, repeat the flow against [local HTTPS](docs/development/README.md). Preview fixtures cannot verify authorization or storage.

## Make the change

- Keep application features in their app or product. Put shared service behavior in `core/` and browser-safe contracts in `packages/`. Follow the [app guide](docs/development/applications.md) for a new module.
- Read configuration at the runtime boundary. Keep private provider credentials on the server. Use the existing Effect services and error types.
- Extend the nearest test when a caller depends on new behavior. For UI changes, check direct links, keyboard focus, narrow screens, both themes and empty or failed requests. Previews must work without contacting live services.
- Update the relevant [guide](docs/README.md) when you change commands, defaults, permissions or recovery steps.

## Verify and submit

Run `pnpm check` and `pnpm build` from the root. Use `pnpm format` to fix formatting and review the diff before staging. Run the relevant [CI suites](docs/development/ci.md) for database, browser and deployment changes. Use disposable databases for migration tests.

Use a Conventional Commit such as `fix(console): keep focus in the role dialog`. Keep independent changes separate. In the pull request, explain the behavior, how to reproduce it, checks run and any remaining risks. Include sanitized screenshots for visual changes. Document downtime, migration and rollback requirements for operators.

## Release intent

Add a [changeset](docs/operations/publishing.md#publish-a-version) for an operator or app developer change. Use the private CLI for host changes. CI owns the release version.
