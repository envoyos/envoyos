# Application runtime

Run an independent Node application with scoped Effect Layers. Use the generated Journal server as a complete example.

- Provide `server` from `@envoyos/runtime/Server` to HttpRouter.serve. It listens on HOST and PORT, defaulting to 127.0.0.1 and 4100. Merge `health(application)` after startup checks to expose GET /health.
- Provide `database` from `@envoyos/runtime/Database` once at startup. Set DATABASE_URL to a dedicated PostgreSQL database with its own credentials. DATABASE_POOL_MAX defaults to 5 and accepts 1–64.
- Run `migrate(application.id, steps)` before serving. Supply every trusted SQL step in order, starting at version 1. Append steps and leave old SQL unchanged. A transaction lock serializes concurrent starts. Divergent history fails startup. Never include transaction control or interpolated user input.
- Wrap protected operations with `runAuthorized` from `@envoyos/runtime/Session`. Provide the SDK Authority from an authenticated server session. The check matches installation, actor, app, operation, resource and expiry on every call. Never accept grants from request bodies.

The starter runs locally. Adding health and migration layers does not authenticate an application.
