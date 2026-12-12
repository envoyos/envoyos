import { TZDate } from "@date-fns/tz"
import { useAtomSet, useAtomValue } from "@effect/atom-react/Hooks"
import type { Account } from "@envoyos/tide-domain/accounts/Account"
import { type AccountBrief, type BriefField, briefOf, type MemoryEntry } from "@envoyos/tide-domain/memory/Memory"
import { Input } from "@envoyos/tide-ui/input"
import { Skeleton } from "@envoyos/tide-ui/skeleton"
import { Textarea } from "@envoyos/tide-ui/textarea"
import { ProposalRow } from "@envoyos/tide-ui/tide/memory/proposal-row"
import * as Exit from "effect/Exit"
import { useAutosave } from "../hooks/useAutosave.ts"
import { SaveError } from "./SaveError.tsx"

import { format } from "date-fns"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { useCallback, useEffect, useMemo, useRef } from "react"
import { memoryListAtom, memoryMoveFor } from "../../../atoms/memory.ts"
import { useMemoryMove } from "../../../hooks/useMemoryMove.ts"
import { useNow } from "../../../hooks/useNow.ts"
import { type BriefValues, briefValuesOf, briefWrites } from "../model/accountForm.ts"

const FIELDS: ReadonlyArray<readonly [BriefField, string, string?]> = [
  ["focus", "Focus"],
  ["audience", "Audience"],
  ["voice", "Voice"],
  ["pillars", "Topics", "Separate with commas"],
  ["avoid", "Avoid", "Separate with commas"],
  ["goal", "Goal"],
  ["cadence", "Posting frequency"]
]

const NO_ENTRIES: ReadonlyArray<MemoryEntry> = []
const EMPTY = briefOf([])
const EMPTY_VALUES = briefValuesOf(EMPTY)

function Proposal({ entry }: { readonly entry: MemoryEntry }) {
  const run = useMemoryMove()
  const accept = useCallback(() => run({ _tag: "Accept", id: entry.id }, "Couldn't accept it"), [entry.id, run])
  const reject = useCallback(
    (why?: string) =>
      run({ _tag: "Reject", id: entry.id, ...(why === undefined ? {} : { why }) }, "Couldn't turn it down"),
    [entry.id, run]
  )
  const edit = useCallback(async (text: string) => {
    if (await run({ _tag: "Update", id: entry.id, changes: { text } }, "Couldn't save it")) await accept()
  }, [accept, entry.id, run])
  return <ProposalRow entry={entry} onAccept={accept} onEdit={edit} onReject={reject} />
}

/** The inputs for one field, bound to the form's values. */
function Inputs({ field, values, onValues }: {
  readonly field: BriefField
  readonly values: BriefValues
  readonly onValues: (values: BriefValues) => void
}) {
  const text = useCallback(
    (key: "focus" | "audience" | "voice" | "pillars" | "avoid") =>
    (event: { readonly target: { readonly value: string } }) => onValues({ ...values, [key]: event.target.value }),
    [onValues, values]
  )
  const goal = useCallback(
    (key: "followers" | "by") => (event: { readonly target: { readonly value: string } }) =>
      onValues({ ...values, goal: { ...values.goal, [key]: event.target.value } }),
    [onValues, values]
  )
  const cadence = useCallback(
    (key: "posts" | "replies" | "threads" | "long") => (event: { readonly target: { readonly value: string } }) =>
      onValues({ ...values, cadence: { ...values.cadence, [key]: event.target.value } }),
    [onValues, values]
  )
  switch (field) {
    case "voice":
    case "focus":
    case "audience":
    case "pillars":
    case "avoid":
      return (
        <Textarea
          aria-label={field}
          value={values[field]}
          onChange={text(field)}
          maxLength={500}
          className="min-h-[68px] rounded-xl px-3 py-2"
        />
      )
    case "goal":
      return (
        <div className="flex flex-wrap items-center gap-2 text-[14px] text-fg-muted">
          <Input
            aria-label="Followers"
            inputMode="numeric"
            value={values.goal.followers}
            onChange={goal("followers")}
            className="w-28"
          />
          followers by
          <Input aria-label="By" type="date" value={values.goal.by} onChange={goal("by")} className="w-44" />
        </div>
      )
    case "cadence":
      return (
        <div className="flex flex-wrap items-center gap-2 text-[14px] text-fg-muted">
          <Input
            aria-label="Posts"
            inputMode="numeric"
            value={values.cadence.posts}
            onChange={cadence("posts")}
            className="w-16"
          />
          posts and
          <Input
            aria-label="Replies"
            inputMode="numeric"
            value={values.cadence.replies}
            onChange={cadence("replies")}
            className="w-16"
          />
          replies a day,
          <Input
            aria-label="Threads a week"
            inputMode="numeric"
            value={values.cadence.threads}
            onChange={cadence("threads")}
            className="w-16"
          />
          threads a week,
          <Input
            aria-label="Long pieces a month"
            inputMode="numeric"
            value={values.cadence.long}
            onChange={cadence("long")}
            className="w-16"
          />
          long pieces a month
        </div>
      )
    default:
      return null
  }
}

function FieldRow({ account, field, label, hint, brief, entries, today }: {
  readonly account: Account
  readonly field: BriefField
  readonly label: string
  readonly hint: string | undefined
  readonly brief: AccountBrief
  readonly entries: ReadonlyArray<MemoryEntry>
  readonly today: string
}) {
  const move = useAtomSet(memoryMoveFor(account.id + ":" + field), { mode: "promiseExit" })
  const active = entries.find((entry) => entry.field === field && entry.status === "active")
  const current = useRef(active)
  useEffect(() => {
    current.current = active
  }, [active])
  const defaults = useMemo(() => briefValuesOf(brief), [brief])
  const save = useCallback(async (values: BriefValues) => {
    // Only validate the field being edited. A past goal must not prevent a voice change.
    const result = briefWrites(account.id, EMPTY, { ...EMPTY_VALUES, [field]: values[field] }, today)
    if (result._tag === "Refused") return result.problem
    const input = result.writes[0]
    const existing = current.current
    if (!input && !existing) return null
    const exit = input ? await move({ _tag: "Write", input }) : await move({ _tag: "Retire", id: existing!.id })
    if (Exit.isFailure(exit)) return "Couldn’t save " + label.toLowerCase() + "."
    current.current = input ? exit.value : undefined
    return null
  }, [account.id, field, label, move, today])
  const { value, change, flush, ...state } = useAutosave(defaults, save)
  const proposals = entries.filter((entry) => entry.field === field && entry.status === "proposed")
  return (
    <div className="grid min-w-0 gap-2 py-3" onBlur={flush}>
      {proposals.map((entry) => <Proposal key={entry.id} entry={entry} />)}
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <span className="text-[15px] font-semibold">{label}</span>
        <SaveError {...state} />
      </div>
      {hint && <div className="text-[13px] text-fg-muted">{hint}</div>}
      <Inputs field={field} values={value} onValues={change} />
    </div>
  )
}

export function BriefEditor({ account, timeZone }: { readonly account: Account; readonly timeZone: string }) {
  const filters = useMemo(() => ({ scope: "account", account: account.id, kind: "brief" }) as const, [account.id])
  const result = useAtomValue(memoryListAtom(filters))
  const entries = AsyncResult.isSuccess(result) ? result.value.items : NO_ENTRIES
  if (AsyncResult.isFailure(result)) return <p role="alert">Couldn’t load the writing brief.</p>
  return (
    <Skeleton loading={!AsyncResult.isSuccess(result)} label="Loading writing brief">
      <BriefFields account={account} timeZone={timeZone} entries={entries} />
    </Skeleton>
  )
}

export function BriefFields(
  { account, timeZone, entries = NO_ENTRIES }: {
    readonly account: Account
    readonly timeZone: string
    readonly entries?: ReadonlyArray<MemoryEntry>
  }
) {
  const brief = useMemo(() => briefOf(entries.filter((entry) => entry.status === "active")), [entries])
  const now = useNow(60_000)
  const today = format(new TZDate(now, timeZone), "yyyy-MM-dd")
  return (
    <div className="flex flex-col">
      {FIELDS.map(([field, label, hint]) => (
        <FieldRow
          key={field}
          account={account}
          field={field}
          label={label}
          hint={hint}
          brief={brief}
          entries={entries}
          today={today}
        />
      ))}
    </div>
  )
}
