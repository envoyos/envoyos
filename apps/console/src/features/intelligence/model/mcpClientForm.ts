/**
 * The consent screen's selection and the rules that turn it into the access an MCP client receives.
 * @stability unstable
 * @since 0.0.1
 */
import { Changes, consentLimits, McpRegistration, systemApp, SystemTool } from "@envoyos/protocol/Mcp"
import { Schema, SchemaGetter } from "effect"

import type { AppPermission, ConnectedPermission } from "./mcpPermissions.ts"

/**
 * What the consent screen holds: the keys of the selected permissions, and whether the client asks before it changes
 * something.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const McpClientValues = Schema.Struct({ selected: Schema.Array(Schema.String), changes: Changes })

/**
 * The permissions the owner can choose from.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface McpClientContext {
  readonly native: ReadonlyArray<AppPermission>
  readonly connected: ReadonlyArray<ConnectedPermission>
}

/**
 * The selection a consent page opens with: everything the owner's apps and EnvoyOS offer, and changes allowed, since
 * the owner runs this system for themselves. Connected accounts hold mail and files, so the owner turns them on.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const initialConsent = ({ native }: McpClientContext): typeof McpClientValues.Type => ({
  selected: native.map(({ key }) => key),
  changes: "allow"
})

/**
 * Resolve selected keys to the app permissions and account grants still on offer. A key that is no longer offered
 * is dropped, so the client never receives a choice the owner did not see. `writes` is true once a selected tool
 * changes something.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function consentSelection({ native, connected }: McpClientContext, keys: ReadonlyArray<string>) {
  const available = new Set([...native, ...connected].map(({ key }) => key))
  const selected = new Set(keys.filter((key) => available.has(key)))
  const accounts = connected.filter(({ key }) => selected.has(key))
  const grants = accounts.map(({ grant }) => grant)
  const offered = native.filter(({ key }) => selected.has(key))
  const items = offered.filter(({ app }) => app !== systemApp)
  const system = offered.filter(({ app }) => app === systemApp).map(({ name }) => name).filter(Schema.is(SystemTool))
  const writes = [...items, ...accounts].some(({ write }) => write)
  const apps = new Set([...grants, ...items].map(({ app }) => app))
  const limit = apps.size > consentLimits.apps
    ? "Select up to " + consentLimits.apps + " apps per client, including connected tools."
    : grants.length > consentLimits.operations
    ? "Select up to " + consentLimits.operations + " connected tools per client."
    : undefined

  return { selected, grants, items, system, apps, writes, limit }
}

const { request: _, ...fields } = McpRegistration.fields

/**
 * The registration without its request ID, which comes from the URL rather than the form.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const McpConsent = Schema.Struct(fields)

/**
 * Decode the selection to the scopes and grants a client receives. Each app gets the tools and content the owner
 * selected, pinned to the reviewed release. A client that can only read keeps `ask`, so a later grant starts careful.
 *
 * ```ts
 * import { Option, Schema } from "effect"
 * import { mcpClientForm } from "./features/intelligence/model/mcpClientForm.ts"
 *
 * const decode = Schema.decodeUnknownOption(mcpClientForm({ native: [], connected: [] }))
 * Option.isNone(decode({ selected: [], changes: "allow" })) // true: nothing is selected
 * ```
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const mcpClientForm = (context: McpClientContext) =>
  McpClientValues.check(
    Schema.makeFilter(({ selected }) => {
      const { selected: chosen, limit } = consentSelection(context, selected)

      return limit ?? (chosen.size > 0 || { path: ["selected"], issue: "Select at least one permission." })
    })
  ).pipe(
    Schema.decodeTo(McpConsent, {
      decode: SchemaGetter.transform(({ selected, changes }) => {
        const { grants, items, system, apps, writes } = consentSelection(context, selected)

        return {
          ongoing: true,
          discovery: "dynamic" as const,
          system,
          changes: writes ? changes : "ask" as const,
          scopes: [...apps].map((app) => {
            const permissions = items.filter((item) => item.app === app)
            const tools = permissions.filter((item) => item.kind === "Tool")
            const connected = grants.some((grant) => grant.app === app)
            const first = permissions[0]

            return {
              app,
              resources: connected,
              prompts: connected,
              ...(first && {
                revision: first.revision,
                content: permissions.filter((item) => item.kind !== "Tool").map((item) => item.name)
              }),
              ...(tools.length && {
                tools: tools.map((tool) => tool.name),
                native: tools.some((tool) => tool.write) ? "write" as const : "read" as const
              })
            }
          }),
          grants
        }
      }),
      // The scopes do not say which keys produced them, so encoding starts from an empty selection.
      encode: SchemaGetter.transform(({ changes }) => ({ selected: [], changes }))
    })
  )
