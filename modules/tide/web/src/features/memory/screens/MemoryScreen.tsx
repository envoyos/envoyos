import { useAtomValue } from "@effect/atom-react/Hooks"
import type { AccountId } from "@envoyos/tide-domain/Ids"
import { type MemoryEntry, MemoryKind, MemoryScope } from "@envoyos/tide-domain/memory/Memory"
import { NativeSelect, NativeSelectOption } from "@envoyos/tide-ui/native-select"
import { SegmentedControl, SegmentedControlItem } from "@envoyos/tide-ui/segmented-control"
import { Skeleton } from "@envoyos/tide-ui/skeleton"
import { LoadProblem } from "@envoyos/tide-ui/tide/load-problem"
import { HistoryItem } from "@envoyos/tide-ui/tide/memory/history-item"
import { MemoryRow } from "@envoyos/tide-ui/tide/memory/memory-row"
import { kindWords } from "@envoyos/tide-ui/tide/memory/memory-words"
import { ProposalRow } from "@envoyos/tide-ui/tide/memory/proposal-row"
import { SettingsSection } from "@envoyos/tide-ui/tide/settings/settings-section"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { type ChangeEvent, useCallback, useMemo } from "react"
import { accountsAtom } from "../../../atoms/accounts.ts"
import { type MemoryFilters, memoryHistoryPages, memoryListAtom } from "../../../atoms/memory.ts"
import { ListFooter } from "../../../components/ListFooter.tsx"
import { useMemoryMove } from "../../../hooks/useMemoryMove.ts"
import { usePaged } from "../../../hooks/usePaged.ts"
import { type MemorySearch, withFilter } from "../model/filters.ts"
import { groupByScope } from "../model/groups.ts"

const NO_ACCOUNTS: ReadonlyArray<{ readonly id: AccountId; readonly handle: string }> = []
const SCOPES: Readonly<Record<MemoryScope, string>> = {
  you: "You",
  account: "Accounts",
  person: "People",
  post: "Posts"
}
const STATUSES = [["current", "Current"], ["proposed", "Proposed"], ["retired", "Retired"]] as const
const LOADING = (
  <Skeleton loading label="Loading changes">
    <div className="grid gap-6 py-3">
      {[1, 2, 3].map((key) => (
        <div key={key} className="grid gap-2">
          <strong className="text-sm">Writing preferences</strong>
          <p className="text-[15px]">Keep replies specific and use a concrete example when answering a question.</p>
        </div>
      ))}
    </div>
  </Skeleton>
)

function Entry({ entry, scopeLabel }: { readonly entry: MemoryEntry; readonly scopeLabel: string | undefined }) {
  const run = useMemoryMove()
  const edit = useCallback(
    (text: string) => run({ _tag: "Update", id: entry.id, changes: { text } }, "Couldn't save it"),
    [
      entry.id,
      run
    ]
  )
  const retire = useCallback(() => run({ _tag: "Retire", id: entry.id }, "Couldn't retire it"), [entry.id, run])
  const restore = useCallback(() => run({ _tag: "Restore", id: entry.id }, "Couldn't bring it back"), [entry.id, run])
  const accept = useCallback(() => run({ _tag: "Accept", id: entry.id }, "Couldn't accept it"), [entry.id, run])
  const reject = useCallback(
    (why?: string) =>
      run({ _tag: "Reject", id: entry.id, ...(why === undefined ? {} : { why }) }, "Couldn't turn it down"),
    [entry.id, run]
  )
  const editThenAccept = useCallback(async (text: string) => {
    if (await run({ _tag: "Update", id: entry.id, changes: { text } }, "Couldn't save it")) await accept()
  }, [accept, entry.id, run])
  const label = scopeLabel === undefined ? {} : { scopeLabel }
  if (entry.status === "proposed" || entry.retireProposal !== null) {
    return <ProposalRow entry={entry} onAccept={accept} onEdit={editThenAccept} onReject={reject} {...label} />
  }
  return entry.status === "retired" ?
    <MemoryRow entry={entry} onRestore={restore} {...label} /> :
    <MemoryRow entry={entry} onEdit={edit} onRetire={retire} {...label} />
}

function Filters({ search, accounts, onSearch }: {
  readonly search: MemorySearch
  readonly accounts: ReadonlyArray<{ readonly id: AccountId; readonly handle: string }>
  readonly onSearch: (search: MemorySearch) => void
}) {
  const pick = useCallback(
    (filter: keyof MemorySearch) => (event: ChangeEvent<HTMLSelectElement>) =>
      onSearch(withFilter(search, filter, event.target.value)),
    [onSearch, search]
  )
  const status = useCallback(
    (value: string | null) =>
      onSearch(withFilter(search, "status", value === "current" || value === null ? "all" : value)),
    [onSearch, search]
  )
  return (
    <div className="flex flex-wrap items-center gap-2 [&>[data-slot=native-select]]:w-auto [&>[data-slot=native-select]]:min-w-36">
      <SegmentedControl size="sm" value={search.status ?? "current"} onValueChange={status} aria-label="Status">
        {STATUSES.map(([value, label]) => (
          <SegmentedControlItem key={value} value={value}>{label}</SegmentedControlItem>
        ))}
      </SegmentedControl>
      <NativeSelect size="sm" aria-label="Whose" value={search.scope ?? "all"} onChange={pick("scope")}>
        <NativeSelectOption value="all">Everyone</NativeSelectOption>
        {MemoryScope.literals.map((scope) => (
          <NativeSelectOption key={scope} value={scope}>{SCOPES[scope]}</NativeSelectOption>
        ))}
      </NativeSelect>
      {accounts.length < 2 ?
        null :
        (
          <NativeSelect size="sm" aria-label="Account" value={search.account ?? "all"} onChange={pick("account")}>
            <NativeSelectOption value="all">Every account</NativeSelectOption>
            {accounts.map((account) => (
              <NativeSelectOption key={account.id} value={account.id}>@{account.handle}</NativeSelectOption>
            ))}
          </NativeSelect>
        )}
      <NativeSelect size="sm" aria-label="Kind" value={search.kind ?? "all"} onChange={pick("kind")}>
        <NativeSelectOption value="all">Every kind</NativeSelectOption>
        {MemoryKind.literals.map((kind) => (
          <NativeSelectOption key={kind} value={kind}>{kindWords({ kind, field: null })}</NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  )
}

function History({ account }: { readonly account: AccountId | undefined }) {
  const query = useMemo(() => JSON.stringify(account === undefined ? {} : { account }), [account])
  const history = usePaged(memoryHistoryPages.pages, memoryHistoryPages.page, query)
  if (history.failed) return <LoadProblem onRetry={history.retry}>Couldn't load memory's history.</LoadProblem>
  if (history.items === undefined) return LOADING
  if (history.items.length === 0) return <p className="py-3 text-[14px] text-fg-muted">No changes yet.</p>
  return (
    <div className="flex flex-col">
      {history.items.map((change) => (
        <HistoryItem
          key={change.event.id}
          event={change.event}
          entryText={change.text}
        />
      ))}
      <ListFooter list={history} loading={LOADING} problem="Couldn't load older changes." />
    </div>
  )
}

/**
 * Settings, Memory: what tide knows and what it proposes. Filters by status, whose, account and kind; then the
 * proposals, the entries grouped by scope (You, each account, People, Posts), and every change, newest first.
 */
export function MemoryScreen({ search, onSearch }: {
  readonly search: MemorySearch
  readonly onSearch: (search: MemorySearch) => void
}) {
  const accountsResult = useAtomValue(accountsAtom)
  const accounts = AsyncResult.isSuccess(accountsResult) ? accountsResult.value : NO_ACCOUNTS
  const filters = useMemo((): MemoryFilters => ({
    ...(search.scope === undefined ? {} : { scope: search.scope }),
    ...(search.account === undefined ? {} : { account: search.account }),
    ...(search.kind === undefined ? {} : { kind: search.kind }),
    ...(search.status === undefined ? {} : { status: search.status })
  }), [search])
  const entries = useAtomValue(memoryListAtom(filters))
  const items = AsyncResult.isSuccess(entries) ? entries.value.items : undefined
  const proposals = items?.filter((entry) => entry.status === "proposed" || entry.retireProposal !== null) ?? []
  const settled = items?.filter((entry) => !proposals.includes(entry)) ?? []
  const groups = groupByScope(settled, accounts)

  return (
    <>
      <Filters search={search} accounts={accounts} onSearch={onSearch} />
      {AsyncResult.isFailure(entries)
        ? <LoadProblem>Couldn't load memory.</LoadProblem>
        : items === undefined
        ? LOADING
        : null}
      {proposals.length === 0 ?
        null :
        (
          <SettingsSection
            title="Proposed"
            description="Only accepted suggestions enter memory."
          >
            {proposals.map((entry) => <Entry key={entry.id} entry={entry} scopeLabel={undefined} />)}
          </SettingsSection>
        )}
      {items !== undefined && settled.length === 0 && proposals.length === 0 ?
        (
          <p className="text-[14px] leading-5 text-fg-muted">
            No memories here yet. Add one from a profile or post.
          </p>
        ) :
        null}
      {groups.map((group) => (
        <SettingsSection key={group.key} title={group.label}>
          {group.entries.map((entry) => <Entry key={entry.id} entry={entry} scopeLabel={undefined} />)}
        </SettingsSection>
      ))}
      {items !== undefined && (
        <SettingsSection title="History">
          <History account={search.account} />
        </SettingsSection>
      )}
    </>
  )
}
