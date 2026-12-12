/**
 * Who did something in tide: the owner, their cycle agent over MCP, one of the server's models, Ask, or tide itself.
 * Memory records it now; suggestions move to it in a later phase.
 *
 * @since 0.0.1
 */
import * as Schema from "effect/Schema"
import { ConversationId, CycleId, DeviceId } from "./Ids.ts"

/**
 * Who made a change:
 * - `owner`: the user, in the web app, the extension or Telegram; a device token adds its device;
 * - `cycle`: the owner's agent over MCP, with its device, the cycle it works in (none outside one) and its client's
 *   name once known;
 * - `model`: one of the server's model jobs, with the cycle it works in when it runs one (the fallback);
 * - `ask`: Ask tide, in one conversation;
 * - `server`: tide itself (matching, expiry, measuring), with why.
 *
 * **Example** (The old shape is refused)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import * as Schema from "effect/Schema"
 * import { Origin } from "@envoyos/tide-domain/Origin"
 *
 * assert.isTrue(Schema.is(Origin)({ kind: "owner" }))
 * assert.isFalse(Schema.is(Origin)({ kind: "user" }))
 * ```
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Origin = Schema.Union([
  Schema.Struct({ kind: Schema.Literal("owner"), deviceId: Schema.optionalKey(DeviceId) }),
  Schema.Struct({
    kind: Schema.Literal("cycle"),
    deviceId: DeviceId,
    cycleId: Schema.optionalKey(CycleId),
    client: Schema.optionalKey(Schema.String)
  }),
  Schema.Struct({
    kind: Schema.Literal("model"),
    job: Schema.String,
    model: Schema.String,
    cycleId: Schema.optionalKey(CycleId)
  }),
  Schema.Struct({ kind: Schema.Literal("ask"), conversationId: ConversationId, model: Schema.String }),
  Schema.Struct({ kind: Schema.Literal("server"), reason: Schema.String })
]).annotate({ identifier: "@envoyos/tide-domain/Origin/Origin" })

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Origin = typeof Origin.Type

/**
 * The kind of author an origin names: `owner`, `cycle`, `model`, `ask` or `server`.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Author = Origin["kind"]
