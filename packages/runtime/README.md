# Application runtime

Run an independent Node application with scoped Effect Layers. Use the generated Journal server as a complete example.

- Provide `server` from `@envoyos/runtime/Server` to HttpRouter.serve. It listens on HOST and PORT, defaulting to 127.0.0.1 and 4100. Merge `health(application)` after startup checks to expose GET /health.
- Provide `database` from `@envoyos/runtime/Database` once at startup. Set DATABASE_URL to a dedicated PostgreSQL database with its own credentials. DATABASE_POOL_MAX defaults to 5 and accepts 1–64.
- Run `migrate(application.id, steps)` before serving. Supply every trusted SQL step in order, starting at version 1. Append steps and leave old SQL unchanged. A transaction lock serializes concurrent starts. Divergent history fails startup. Never include transaction control or interpolated user input.
- Wrap protected operations with `runAuthorized` from `@envoyos/runtime/Session`. Provide the SDK Authority from an authenticated server session. The check matches installation, actor, app, operation, resource and expiry on every call. Never accept grants from request bodies.

## Installed applications

Acquire `installed(application)` from `@envoyos/runtime/Installed` with `FetchHttpClient.layer` at startup. Merge `auth.routes` into the server. Apply `routes.pipe(Layer.provide(auth.protect))` to every private API group. The public `web(application)` layer serves the Vite shell and assets from `dist/web`. Keep secrets and user content out of that directory.

Supply `ENVOYOS_ISSUER` (the HTTPS API origin), `ENVOYOS_ORIGIN` (the registered app origin), `ENVOYOS_INSTALLATION` (UUID) and `ENVOYOS_CREDENTIAL` (the server's enrolled secret). Preserve the public Host header at the proxy. Exclude callback query strings and authorization headers from logs.

Start at `/auth/login`. The runtime exchanges a single-use code at `/auth/callback` and sets a secure host-only cookie. Fetch `/auth/session` for the actor, revision and CSRF proof. Send the proof in `x-csrf` on same-origin writes. Every protected request checks the current session online. Open HTTP streams repeat the check every five seconds and close on denial or issuer failure. Reauthentication is required after an installation revision changes.

Read `yield* InstalledSession` inside a protected route. Call `yield* current.check("ai.generate", "entry/1")` before each delegated operation and proceed only on `decision === "allow"`. Validate resource ownership in the app as well. Only opt into `{ allowGuests: true }` after implementing resource isolation for invited users. The starter applies `auth.protectWith` to check `entries.read` or `entries.write` for each route. A confirmed reader may read the entire journal. Only the owner may write.
