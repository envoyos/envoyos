# EnvoyOS

Read the release version from the CLI package. Use `@envoyos/*` for workspace packages. Keep them private unless the owner requests publication. Check the tree before assuming a service or command exists.

## Product direction and priorities

EnvoyOS is a personal OS for one owner, invited family and occasional testers. Build an opinionated application platform around Effect v4, TypeScript and the EnvoyOS SDK. Every supported app plugs into Core. Keep static tools simple and use the supported SPA or Effect server path for richer apps. Add SSR only for a concrete app need. Leave arbitrary container hosting, framework compatibility and general deployment tooling to existing platforms.

Core owns shared identity, permissions, AI, storage, search, workflows, notifications and telemetry. Apps own their business rules, UI, data and migrations. Keep one PostgreSQL service and isolate app access. Require a real app use case before adding another platform service.

Follow the 20-phase personal OS roadmap in order.

1. Complete and verify all 20 infrastructure phases, including the Tide work and reference fixtures each phase requires. Fix correctness issues as they arise.
2. Improve Console's UI and fix its remaining bugs. Do the same for Tide.
3. Then build new daily-use apps such as Notes and Drive.

If a request would take us off this course, say no to the detour. Explain what it would delay and recommend the next step on the roadmap. Treat a deliberate change to the product goal as a separate decision and update this guidance explicitly.

## Beta reset policy

Until EnvoyOS leaves beta, target fresh installs. Breaking changes are allowed. Squash unpublished schema work and replace earlier beta migrations with a verified baseline when useful. Skip compatibility layers, data backfills for prior betas and upgrade paths that exist only for older beta deployments. Document reset requirements before release. Verify fresh installs, restarts and recovery of the current version.

During development, agents may stop, remove and recreate this project's local development and test containers, clear their Docker volumes and reset or reseed their databases without asking. Verify the Docker context, project and database target first. The owner handles live resets. This permission excludes shared or deployed environments, unrelated Docker resources, provider data, credentials and backups. Revisit it before the first release candidate.

## Where work belongs

- Keep platform plans in the root `research/`. The runtime, infrastructure, shared contracts, Console, Home, system UI and release work belong there.
- Keep each independent product in its own repository with its own `research/`. Keep the whole product together, including its frontend, server, schema, design system and extensions. A product has its own numbering starting at 001.
- For work that crosses a boundary, put the common contract and rollout in the root plan. Link each product's adoption plan in both directions. Keep one owner for each decision.
- In a fresh clone, add a line containing `research/` to the local exclude file returned by `git rev-parse --git-path info/exclude` if absent. The unanchored rule covers every depth. Never force-add local research. Keep durable architecture decisions and runbooks in tracked docs when the behavior lands.
- At each scope, create `plan/`, `progress/` and `scratchpad/` under its research folder. Read relevant root and module plans, latest progress and legacy `progress.md` before work. Use the next local plan number. Write `progress/NNN-P-slug.md` for step P of plan NNN. For unplanned work use `progress/000-YYYY-MM-DD-slug.md`. Include status, date, evidence, commits and next action. Never import scratch work.
- Root plans 001 through 015 describe the release. Root `research/README.md` indexes them locally. A missing research directory in a new clone means the local notes must be transferred separately.

## Clean up local runs

Track the processes, ports, Compose projects, build tags and scratch paths you create. On success, failure or interruption, stop temporary servers and containers and remove their unused networks, test images, build cache and disposable scratch copies. Keep a short verification record and any evidence needed to reproduce an open failure.

Check ownership before deleting anything. Scope cleanup to the run using exact names, labels or a dedicated builder. Never prune the whole Docker host or remove shared caches, user data, volumes, credentials or backups. Leave services running only when requested. Check listeners, Docker resources and disk use before handoff. Report anything left behind and why.

## Engineering

Follow Gilfoyle Mode and Unslop. Model the domain first. Keep authority, persistence and side effects explicit. Prove each change on its real surface. Use Technical Writing for docs. Apply Effect Conventions and Effect Fullstack against the installed version before editing Effect code. Follow Testing Guidelines and Faster CI. Measure before tuning. Keep the full checks on main and the merge queue.

Apps own their appearance. Share contracts and behavior only where useful. Keep browser imports free of server dependencies. Never change a standalone product checkout as a side effect of platform work.

Keep changes in separate Conventional Commits. Do not push, open a PR, publish or deploy without a request.

## Effect-native implementation

Use Effect v4 throughout EnvoyOS, including application code, scripts, configuration and tests. Read settings through Config and ConfigProvider. Provide the environment at the runtime boundary and substitute a provider in tests. Keep secrets Redacted. Use scoped Layers, Effect services, typed errors, Clock, FileSystem, Path and ChildProcess where applicable. Keep pure transformations synchronous.

Do not build internal Promise APIs, use async functions for application workflows or read process.env inside features. Adapt Promise-only third-party APIs at the narrowest edge. Launch a runtime only at an actual entry point. Use Effect Vitest for effectful tests. Playwright callbacks belong to the browser runner.

Follow the server's config, platform, modules and roles boundaries. Keep server tests under test/unit, test/integration or test/e2e with fixtures and setup beside them. Whole-browser journeys belong in apps/e2e.

## Line breaks and readability

- Leave one blank line between external imports and local imports, after the import block, and between independent declarations. Separate a declaration from the next TSDoc block.
- Inside functions and Effect generators, separate each logical step with a blank line. Group related inputs and configuration reads together. Leave space before validation, after guard clauses, between reads and writes, and before a final return that follows other work.
- Give independent statements their own lines. Expand nested conditions, long callbacks and multi-field objects when cramming them onto one line makes the flow harder to scan. Keep a short expression inline when it reads naturally.
- Use the same spacing in tests between setup, action and assertions. Keep related assertions together. Generated files follow their generator.
- Before committing, read each changed function after formatting. Restore missing blank lines by hand. A passing dprint check does not verify logical grouping.
- Comment only when a constraint or reason would otherwise be lost. Keep required tooling annotations.

## Maintainability and API documentation

Write for someone who has never seen the conversation. Group files by domain and keep each file focused on one responsibility. Keep a short, single-use expression near its caller. Extract a named function when it expresses a domain rule, removes real duplication or makes a complex path easier to follow. Avoid top-level helpers that only rename a single operation.

Use full import names, including `Schema`, `HttpApiEndpoint` and `HttpServerResponse`. Avoid initials and abbreviations. Use a descriptive alias only to resolve a name collision or distinguish domain roles.

Before adding a schema, policy, query or adapter, look for its existing owner. Reuse the same definition wherever the contract and meaning match. Start beside the callers, move shared domain logic into its owning core package and keep browser-safe wire contracts under packages. Never pull server code into a browser bundle. Similar shapes with different permissions or lifetimes can stay separate.

Follow Effect TSDoc conventions in source modules. Start each module with a short purpose, `@stability` and `@since`. Document each public declaration with a useful description followed by `@stability`, `@category` and `@since`. Use `unstable` and `0.0.1` for new platform APIs in this release. Explain preconditions, units, side effects and failure behavior when they affect callers. Keep implementation comments for non-obvious reasons. Update docs in the same change as the contract.

Before committing, reread the diff as an external maintainer. Check for duplicate domain rules, redundant queries, unnecessary indirection, missing TSDoc and stale examples. Verify public behavior after moving code.

## Declarations and package boundaries

- Use `@envoyos/database/Columns` for database-generated UUID primary keys, Unix milliseconds, elapsed milliseconds, byte counts and microdollars. Keep nullability, foreign keys, caller-supplied IDs and table-specific defaults visible. Give repeated policy one owner. Avoid local aliases for individual Drizzle methods.
- Inline metric instruments and tagged error construction where used. Construct errors at the failure site so stack traces point to the failing operation.
- Keep a named declaration when it owns a real policy, shared constraints across columns, a public contract or a lifetime such as a scoped service or a React atom. Preserve identity where callers depend on it. Review definitions and their references together in each file.
- Use Node’s `randomUUID()` directly. Use `@envoyos/crypto/Digest` for SHA-256 with explicit hex or base64url output and `@envoyos/crypto/Random` for standard credentials. Keep serialization, protocol-specific codes and signing rules with their owners. Database transactions and migrations belong in database. Exporters and trace policy belong in telemetry.
- Add a package for an independently testable contract used by multiple domains. Give it specific exports and a browser or server boundary. Avoid a general utilities package. Keep credentials, admin clients, database roles and provider implementations out of public exports.
- Treat app capabilities as requests. Check the installation grant, actor, resource scope and quota at the service boundary on every execution path. A frontend toggle never grants access.

## Interface language and layout

- Use short, plain sentences and sentence case in every EnvoyOS surface, including Console, Home, Share, previews, notifications and starter apps. Name the action and the affected object. For errors, say what happened and give a useful next action.
- Never use middle dots, bullets or similar decorative separators to join labels, statuses, dates or counts. Use natural phrasing, separate fields, spacing or a second line. Preserve punctuation in literal identifiers, URLs, filenames and user content.
- Give internal events, operation names and status codes readable labels. Keep raw values available for copying and diagnostics. Use the same names across lists, details, dialogs and search.
- Reuse the UI kit’s status marks, icons, buttons, forms and feedback patterns. Keep alignment and spacing consistent. Reserve space for loading and refreshing data. Keep actions in place across empty, loading, success and error states. Use short, subtle motion and respect reduced motion.
- Review populated and sparse screens in preview and on a local development instance. Include narrow widths, keyboard focus, slow loads and recovery from errors.

## Browser applications

- Keep preview and production in sync for every app, including Console. When changing either surface, update the other in the same change. Share screens, controls, validation and state transitions. Match success, loading, empty, failure and recovery states. Use local fixtures for credentials, data and external effects. Verify the same user journey in both modes and check that preview makes no live API requests. Document any intentional simulation limits.

- Before changing a web app, inspect the equivalent route, screen and atoms in both `~/Projects/Personal/bluechip/apps/web/src` and `~/Projects/envoyos/tide/web/src`. Follow their filenames, folder boundaries, imports and loading patterns. If those checkouts are unavailable, use the existing Console features and these rules.
- Use `src/client.tsx`, `router.tsx`, `routes/__root.tsx` and the signed-in layout `routes/_app.tsx`. Give each destination its own thin file under `routes/_app/`. Group nested pages by URL and use named params for record IDs. Do not use a catch-all page, a page switch or a common renderer that selects every screen by pathname.
- Each route imports its named feature screen and declares its data preload. Keep page composition in `features/<domain>/screens/<Name>Screen.tsx`. Put domain queries and mutations in that feature’s `atoms/`, UI in `components/`, React hooks in `hooks/` and pure rules and types in `model/`. Add only directories with real code. Do not collect unrelated domains in a generic records feature.
- Reserve top-level `atoms/`, `components/`, `hooks/`, `lib/` and `providers/` for code shared across features. Keep the shell responsible for navigation and layout. Keep preview activation in `preview/install.ts`, fixtures under `preview/world/` and simulated changes in `preview/actions.ts`. Preview must never call the live API.
- When adding a page, verify direct navigation, reload, browser history, command search, mobile layout and the app’s preview states. Review the diff against both reference apps before committing.
- Share `EnvoyosApiClient` and `queryKeys`. Keep credentials in the grant registry. Let route loaders and components read the same atoms. Use endpoint queries, keyed families and mutation invalidation. Never serialize protected responses or proofs into HTML.
- Validate TanStack Form inputs with Effect Schema. Use Tailwind utilities for layout and interaction states. Keep theme definitions, base styles and shared utilities in the kit. Reserve inline styles for values measured or calculated at runtime.
- Check the equivalent Tide and Bluechip web modules before changing browser architecture. Keep each endpoint in a small named query or mutation atom owned by its domain. Use keyed families for parameterized reads and independent action state. Keep payloads and invalidation rules beside the operation. A shared screen may select an operation by key. Do not funnel unrelated endpoint calls through one switch, submit atom or request helper.
- Give every browser app its own vite.config.ts, dev and build scripts and src/client.tsx entry. Run preview and release through that config. Keep shared build scripts focused on orchestration, output contracts and budgets. Update the web starter in apps/cli/src/starter/Web.ts when the conventions change. Use the TanStack Router plugin for file-based routes. Single-screen hosts need no router.
