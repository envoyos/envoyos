# @envoyos/tide-domain

What the server, the web app, the extension and the MCP server agree on, and the decisions that need no IO. Depends
only on `effect`; private, kept in a publishable shape.

| Folder or module         | Holds                                                                        |
| ------------------------ | ---------------------------------------------------------------------------- |
| `Api.ts`, `api/`         | `TideApi`, the HTTP contract (Effect `HttpApi`), one group per `api/*Api.ts` |
| `Ids.ts`, `Errors.ts`    | Typed ids (TypeIDs and X's own ids), tagged errors                           |
| `Contract.ts`, `Auth.ts` | The contract version and middlewares, sessions and device tokens             |
| `Page.ts`                | Cursor pagination for list endpoints                                         |
| `accounts/`, `devices/`  | The X accounts tide manages, and the devices that call it                    |

Pure decisions (a calculation, a check) live here as functions with domain names and are tested directly with tables
of examples (`test/unit/`).

```sh
pnpm test --project domain
```
