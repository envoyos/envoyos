# Model Context Protocol

An MCP client can discover tools and invoke them on behalf of the owner. The server restricts the visible catalog to the operations and targets granted to that client.

## Connect an editor

1. Reverify your owner session and create a client in Console under MCP. Select the smallest set of tools and targets the editor needs.
2. Configure the editor for Streamable HTTP at `https://mcp.<domain>/mcp`. Replace `<domain>` with the installation domain and store the issued credential in the editor's secret store.
3. Initialize the session and run `tools/list`. Choose a read operation from the response for the first `tools/call`.

## Where to make changes

[Server.ts](src/Server.ts) exposes the shared Model Context Protocol endpoint over HTTP. [Access.ts](src/Access.ts) verifies the client and session. [Catalogue.ts](src/Catalogue.ts) limits discovery to the client's grants.

Declare application tools in the [release manifest](../../packages/sdk/src/Application.ts). [Installed.ts](src/Installed.ts) checks availability and dispatches calls.

## Check the result

Revoke the client and confirm the session can no longer call the tool. If a tool is absent before revocation, check the client's grant and the current binding revision.

See [client setup](../../docs/intelligence/mcp.md) and the [behavior checks](../../apps/server/test/database/Mcp.test.ts).
