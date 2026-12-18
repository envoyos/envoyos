# Model Context Protocol

An MCP client can discover tools and invoke them on behalf of the owner. The server restricts the visible catalog to the operations and targets granted to that client.

## Connect an editor

1. Copy the MCP URL from Console into your OAuth client.
2. Sign in as the owner. Select the tools and content to share and decide whether to allow renewal.
3. Initialize the session and run `tools/list`. Choose a read operation from the response for the first `tools/call`.

## Where to make changes

[Server.ts](src/Server.ts) exposes the shared Model Context Protocol endpoint over HTTP. [Access.ts](src/Access.ts) verifies the client and session. [Catalogue.ts](src/Catalogue.ts) limits discovery to the client's grants.

[Authorization.ts](src/Authorization.ts) serves OAuth discovery and PKCE. [OAuth.ts](src/OAuth.ts) rotates credentials. [Content.ts](src/Content.ts) registers signed content with per-request visibility checks.

Declare application tools and content in the [release manifest](../../packages/sdk/src/Application.ts). [Installed.ts](src/Installed.ts) checks availability and dispatches calls.

## Check the result

Revoke the client and confirm the session can no longer call the tool. If a tool is absent before revocation, check the client's grant and the current binding revision.

See [client setup](../../docs/intelligence/mcp.md) and the [behavior checks](../../apps/server/test/database/Mcp.test.ts).
