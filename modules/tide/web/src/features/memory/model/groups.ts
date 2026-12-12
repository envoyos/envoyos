// Active memory grouped the way Settings, Memory lists it.
import type { MemoryEntry } from "@envoyos/tide-domain/memory/Memory"

export interface MemoryGroup {
  readonly key: string
  readonly label: string
  readonly entries: ReadonlyArray<MemoryEntry>
}

/**
 * `entries` grouped by scope: You first, then each account by its handle (in `accounts`' order), then People, then
 * Posts. Empty groups are left out; an account tide no longer has reads as "An old account".
 */
export const groupByScope = (
  entries: ReadonlyArray<MemoryEntry>,
  accounts: ReadonlyArray<{ readonly id: string; readonly handle: string }>
): ReadonlyArray<MemoryGroup> => {
  const of = (test: (entry: MemoryEntry) => boolean) => entries.filter(test)
  const known = new Set(accounts.map((account) => account.id))
  const groups: Array<MemoryGroup> = [
    { key: "you", label: "You", entries: of((entry) => entry.scope === "you") },
    ...accounts.map((account) => ({
      key: account.id,
      label: `@${account.handle}`,
      entries: of((entry) => entry.scope === "account" && entry.accountId === account.id)
    })),
    {
      key: "old",
      label: "An old account",
      entries: of((entry) => entry.scope === "account" && !known.has(entry.accountId ?? ""))
    },
    { key: "person", label: "People", entries: of((entry) => entry.scope === "person") },
    { key: "post", label: "Posts", entries: of((entry) => entry.scope === "post") }
  ]
  return groups.filter((group) => group.entries.length > 0)
}
