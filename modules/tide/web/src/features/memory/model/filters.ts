// Settings, Memory's filters as the URL holds them: each read on its own, so an old link never shows an error page.
import { AccountId } from "@envoyos/tide-domain/Ids"
import { MemoryKind, MemoryScope, MemoryStatus } from "@envoyos/tide-domain/memory/Memory"
import * as Option from "effect/Option"
import * as Schema from "effect/Schema"

/** The filters: whose memory (scope, account), what kind, and which status (active and proposed without one). */
export const MemorySearch = Schema.Struct({
  scope: Schema.optionalKey(MemoryScope),
  account: Schema.optionalKey(AccountId),
  kind: Schema.optionalKey(MemoryKind),
  status: Schema.optionalKey(MemoryStatus)
})

export type MemorySearch = typeof MemorySearch.Type

type Filter = keyof MemorySearch

const FILTERS: ReadonlyArray<Filter> = ["scope", "account", "kind", "status"]

/** The filters in `search`, each decoded on its own; one that no longer reads is dropped. */
export const memorySearchOf = (search: Record<string, unknown>): MemorySearch =>
  Object.assign(
    {},
    ...FILTERS.map((filter) =>
      Option.getOrElse(Schema.decodeUnknownOption(MemorySearch)({ [filter]: search[filter] }), () => ({}))
    )
  )

/** `search` with `filter` set to `value`; "all" (the default) leaves the filter out. */
export const withFilter = (search: MemorySearch, filter: Filter, value: string): MemorySearch => {
  const { [filter]: _, ...rest } = search
  return value === "all" ? rest : memorySearchOf({ ...rest, [filter]: value })
}
