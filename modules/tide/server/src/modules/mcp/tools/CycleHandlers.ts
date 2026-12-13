import { ToolCaller } from "@envoyos/tide-domain/tools/Caller"
import { ContextGet, CycleFinish, CycleStart } from "@envoyos/tide-domain/tools/CycleTools"
import * as Toolkit from "effect/ai/Toolkit"
import * as Effect from "effect/Effect"
import { Cycles } from "../../cycles/Cycles.ts"
import { MemoryContext } from "../../memory/MemoryContext.ts"
import { McpCaller } from "../McpCaller.ts"
import { References } from "../References.ts"

/**
 * `tide_context_get`, the cycle group's read.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const CycleReads = Toolkit.make(ContextGet.addDependency(ToolCaller))

/**
 * `tide_cycle_start` and `tide_cycle_finish`.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const CycleWrites = Toolkit.make(CycleStart.addDependency(McpCaller), CycleFinish.addDependency(McpCaller))

const CycleTools = Toolkit.merge(CycleReads, CycleWrites)

/**
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const CycleHandlers = CycleTools.toLayer(Effect.gen(function*() {
  const cycles = yield* Cycles
  const context = yield* MemoryContext
  const references = yield* References

  return CycleTools.of({
    tide_cycle_start: Effect.fnUntraced(function*({ trigger }) {
      const caller = yield* McpCaller
      return yield* cycles.start(caller.userId, { deviceId: caller.deviceId, client: caller.client }, trigger)
    }),
    tide_cycle_finish: Effect.fnUntraced(function*({ id, summary }) {
      const caller = yield* McpCaller
      return yield* cycles.finish(caller.userId, caller.deviceId, id, summary)
    }),
    tide_context_get: Effect.fnUntraced(function*({ account, people, posts }) {
      const { userId } = yield* ToolCaller
      const found = yield* references.account(userId, account)
      const persons = yield* Effect.forEach(people ?? [], (person) => references.person(userId, person))
      const document = yield* context.context(userId, {
        account: found.id,
        people: persons.map((person) => person.id),
        posts
      })
      return document.text
    })
  })
}))
