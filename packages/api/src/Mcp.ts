/**
 * Owner control plane for scoped MCP clients. The transport has its own host.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { grant } from "@envoyos/protocol/Agents"
import { activity, client, registration, session } from "@envoyos/protocol/Mcp"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup } from "effect/http-api"

import { limited, reauthorize, uuid, workflowErrors } from "./Contract.ts"

const error = [...workflowErrors, limited, reauthorize]

const params = { id: uuid }

const success = Schema.Struct(params)

/**
 * Client registration returns a bearer secret once. List and audit endpoints never include it.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const mcp = HttpApiGroup.make("mcp").add(
  HttpApiEndpoint.get("catalogue", "/system/mcp/catalogue", {
    error,
    success: Schema.Array(
      Schema.Struct({
        app: Schema.String,
        name: Schema.String,
        kind: Schema.Literals(["Tool", "Prompt", "Resource", "Skill"]),
        access: Schema.Literals(["read", "write"]),
        description: Schema.String
      })
    )
  }),
  HttpApiEndpoint.get("clients", "/system/mcp/clients", { error, success: Schema.Array(client) }),
  HttpApiEndpoint.post("issue", "/system/mcp/clients", {
    error,
    payload: registration,
    success: Schema.Struct({ client, token: Schema.String })
  }),
  HttpApiEndpoint.post("revoke", "/system/mcp/clients/:id/revoke", { error, params, success }),
  HttpApiEndpoint.get("grants", "/system/mcp/grants", {
    error,
    success: Schema.Array(Schema.Struct({ ...grant.fields, app: Schema.String, client: uuid }))
  }),
  HttpApiEndpoint.get("sessions", "/system/mcp/sessions", { error, success: Schema.Array(session) }),
  HttpApiEndpoint.post("close", "/system/mcp/sessions/:id/close", { error, params, success }),
  HttpApiEndpoint.get("history", "/system/mcp/invocations", { error, success: Schema.Array(activity) })
)
