// Memory, as Home, People, Library and Settings read and change it. Every change reads memory again everywhere.
import type { AccountId, MemoryId, XPostId, XUserId } from "@envoyos/tide-domain/Ids"
import type {
  MemoryChanges,
  MemoryField,
  MemoryInput,
  MemoryKind,
  MemoryScope
} from "@envoyos/tide-domain/memory/Memory"
import * as Effect from "effect/Effect"
import * as Atom from "effect/reactivity/Atom"
import { liveReactivityKey, memoryReactivityKey, TideApiClient } from "../lib/api/client.ts"
import { pageOfKey, pagesFamily } from "../lib/paging.ts"

/** What a memory list filters by; `status` is a comma list (active and proposed without it). */
export interface MemoryFilters {
  readonly scope?: MemoryScope
  readonly account?: AccountId
  readonly person?: XUserId
  readonly post?: XPostId
  readonly kind?: MemoryKind
  readonly status?: string
  readonly field?: MemoryField
}

const KEYS = [memoryReactivityKey, liveReactivityKey]

// Keyed by the filters as text, so two screens asking the same share one atom.
const listFamily = Atom.family((filters: string) =>
  TideApiClient.query("memory", "list", {
    query: { ...(JSON.parse(filters) as MemoryFilters), pageSize: 100 },
    reactivityKeys: KEYS
  })
)

/** Memory entries matching `filters`, newest change first, the first 100. */
export const memoryListAtom = (filters: MemoryFilters) =>
  listFamily(JSON.stringify(filters, Object.keys(filters).toSorted()))

const historyFamily = Atom.family((account: AccountId | "all") =>
  TideApiClient.query("memory", "history", {
    query: account === "all" ? { pageSize: 50 } : { account, pageSize: 50 },
    reactivityKeys: KEYS
  })
)

/** Every change to memory, newest first, the first 50; with an account, only its entries'. */
export const memoryHistoryAtom = (account: AccountId | undefined) => historyFamily(account ?? "all")

const historyPageAtom = Atom.family((key: string) => {
  const { query, token } = pageOfKey(key)
  const { account } = JSON.parse(query) as { readonly account?: AccountId }
  return TideApiClient.query("memory", "history", {
    query: {
      ...(account === undefined ? {} : { account }),
      pageSize: 30,
      ...(token === "" ? {} : { pageToken: token })
    },
    reactivityKeys: KEYS
  })
})

/** Memory's history page by page, for `usePaged`; the query is `{ account? }` as JSON. */
export const memoryHistoryPages = { page: historyPageAtom, pages: pagesFamily(historyPageAtom) }

/** A change to memory, as the owner makes it. */
export type MemoryMove =
  | { readonly _tag: "Write"; readonly input: MemoryInput }
  | { readonly _tag: "Update"; readonly id: MemoryId; readonly changes: MemoryChanges }
  /** Makes a proposal active, or carries out a proposal to retire an entry. */
  | { readonly _tag: "Accept"; readonly id: MemoryId }
  | { readonly _tag: "Reject"; readonly id: MemoryId; readonly why?: string }
  | { readonly _tag: "Retire"; readonly id: MemoryId }
  | { readonly _tag: "Restore"; readonly id: MemoryId }

/** Makes a memory move and reads memory again everywhere; succeeds with the entry as it now stands. */
export const memoryMoveFor = Atom.family((_key: string) =>
  TideApiClient.runtime.fn(
    Effect.fnUntraced(function*(move: MemoryMove) {
      const client = yield* TideApiClient
      switch (move._tag) {
        case "Write":
          return yield* client.memory.create({ payload: move.input })
        case "Update":
          return yield* client.memory.update({ params: { id: move.id }, payload: move.changes })
        case "Accept":
          return yield* client.memory.accept({ params: { id: move.id } })
        case "Reject":
          return yield* client.memory.reject({
            params: { id: move.id },
            payload: move.why === undefined ? {} : { why: move.why }
          })
        case "Retire":
          return yield* client.memory.retire({ params: { id: move.id }, payload: {} })
        case "Restore":
          return yield* client.memory.restore({ params: { id: move.id } })
      }
    }),
    { reactivityKeys: [memoryReactivityKey] }
  )
)

export const moveMemoryAtom = memoryMoveFor("shared")
