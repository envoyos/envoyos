# HTTP API

These contracts define the routes, payloads and errors that a browser and server agree on. The server implements each operation and the browser builds its client from the same definition.

## Add an operation

1. Find the group that owns the resource. Give the operation a unique name and declare its method, path, parameters and response schemas.
2. Reuse the existing resource ID and failure schemas. Follow a neighboring operation with the same permission requirements when choosing middleware.
3. Implement the operation in the matching [server module](../../apps/server/src/modules). Expose it through the typed client and update the calling app.

## Where to make changes

The server and [browser client](../client/README.md) share these Effect HTTP contracts. [Api.ts](src/Api.ts) defines the system endpoints and [Contract.ts](src/Contract.ts) defines common identifiers and the error lists. The error classes come from `@envoyos/sdk/Errors`. [Security.ts](src/Security.ts) declares the authentication middleware. Each group carries one of them, and [the server](../../apps/server/src/platform/http/Security.ts) implements them. A session group names its cookie with the `Surface` annotation.

For an endpoint change, update the domain group and its server implementation together. Check the [OpenAPI and access tests](../../apps/server/test/integration/Api.test.ts) with `pnpm test:integration` at the repository root.

## Check the result

Start `pnpm dev` and open `/docs` on the API origin. The reference and `/openapi.json` exist only with developer tools on (`OS_DEVELOPER_TOOLS=true`) or with `FIXTURES=true`. Otherwise both answer 404. Find the operation by path. Compare the documented payload and response with the browser request. Exercise both an authorized call and a call from a session without the required grant.
