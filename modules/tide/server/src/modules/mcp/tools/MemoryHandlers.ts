import { ToolCaller } from "@envoyos/tide-domain/tools/Caller"
import { MemoryList, MemoryRetire, MemoryUpdate, MemoryWrite } from "@envoyos/tide-domain/tools/MemoryTools"
import { shortMemory } from "@envoyos/tide-domain/tools/Shapes"
import * as Toolkit from "effect/ai/Toolkit"
import * as Effect from "effect/Effect"
import { Accounts } from "../../accounts/Accounts.ts"
import { Memory } from "../../memory/Memory.ts"
import { References } from "../References.ts"

/**
 * `tide_memory_list`, the memory group's read.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const MemoryReads = Toolkit.make(MemoryList.addDependency(ToolCaller))

/**
 * `tide_memory_write`, `tide_memory_update` and `tide_memory_retire`.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const MemoryWrites = Toolkit.make(
  MemoryWrite.addDependency(ToolCaller),
  MemoryUpdate.addDependency(ToolCaller),
  MemoryRetire.addDependency(ToolCaller)
)

const MemoryTools = Toolkit.merge(MemoryReads, MemoryWrites)

/**
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const MemoryHandlers = MemoryTools.toLayer(Effect.gen(function*() {
  const memory = yield* Memory
  const accounts = yield* Accounts
  const references = yield* References

  // An account or person named by reference, as the ids memory keeps.
  const resolve = Effect.fnUntraced(function*(
    userId: ToolCaller["Service"]["userId"],
    named: { readonly account?: string | undefined; readonly person?: string | undefined }
  ) {
    const account = named.account === undefined ? undefined : (yield* references.account(userId, named.account)).id
    const person = named.person === undefined ? undefined : (yield* references.person(userId, named.person)).id
    return { account, person }
  })

  return MemoryTools.of({
    tide_memory_list: Effect.fnUntraced(function*({ detail, status, account, person, ...query }) {
      const { userId } = yield* ToolCaller
      const page = yield* memory.list(userId, {
        ...query,
        ...(yield* resolve(userId, { account, person })),
        statuses: status
      })
      if (detail === "full") return page
      const handles = new Map((yield* accounts.list(userId)).map((each) => [each.id as string, each.handle]))
      return {
        items: page.items.map((entry) => shortMemory(entry, handles.get(entry.accountId ?? "") ?? null)),
        nextPageToken: page.nextPageToken
      }
    }),
    tide_memory_write: Effect.fnUntraced(function*({ account, person, ...input }, { toolCallId }) {
      const caller = yield* ToolCaller
      const named = yield* resolve(caller.userId, { account, person })
      // Written after reading text from X: each piece of evidence says so, and the entry waits as a proposal.
      const untrusted = yield* caller.untrustedBefore(toolCallId)
      const evidence = untrusted ?
        { evidence: (input.evidence ?? [{ type: "message" as const }]).map((each) => ({ ...each, untrusted: true })) } :
        {}
      return yield* memory.write(caller.userId, caller.origin, {
        ...input,
        ...evidence,
        ...(named.account === undefined ? {} : { account: named.account }),
        ...(named.person === undefined ? {} : { person: named.person })
      })
    }),
    tide_memory_update: Effect.fnUntraced(function*({ id, text, data, signal, evidence, status }) {
      const caller = yield* ToolCaller
      const by = caller.origin
      if (status === "active") return yield* memory.promote(caller.userId, by, id)
      if (signal === "reinforce") return yield* memory.reinforce(caller.userId, by, id, evidence ?? [])
      if (signal === "contradict") return yield* memory.contradict(caller.userId, by, id, evidence ?? [])
      return yield* memory.edit(caller.userId, by, id, {
        ...(text === undefined ? {} : { text }),
        ...(data === undefined ? {} : { data })
      })
    }),
    tide_memory_retire: Effect.fnUntraced(function*({ id, why }) {
      const caller = yield* ToolCaller
      return yield* memory.retire(caller.userId, caller.origin, id, why)
    })
  })
}))
