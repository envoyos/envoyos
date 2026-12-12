import { useAtomValue } from "@effect/atom-react/Hooks"
import type { XPostId, XUserId } from "@envoyos/tide-domain/Ids"
import type { MemoryData, MemoryEntry } from "@envoyos/tide-domain/memory/Memory"
import { Button } from "@envoyos/tide-ui/button"
import { NativeSelect, NativeSelectOption } from "@envoyos/tide-ui/native-select"
import { Textarea } from "@envoyos/tide-ui/textarea"
import { MemoryRow } from "@envoyos/tide-ui/tide/memory/memory-row"
import { ProposalRow } from "@envoyos/tide-ui/tide/memory/proposal-row"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { type ChangeEvent, useCallback, useMemo, useState } from "react"
import { type MemoryFilters, memoryListAtom } from "../../../atoms/memory.ts"
import { useMemoryMove } from "../../../hooks/useMemoryMove.ts"

const NO_ENTRIES: ReadonlyArray<MemoryEntry> = []
const CIRCLES = ["inner", "peers", "targets"] as const
const RULES = [["always", "Reply as usual"], ["careful", "Reply carefully"], ["never", "Never reply"]] as const

/** Whose memory: a person (with their circle and reply rule) or a post. */
export type MemoryTarget =
  | { readonly scope: "person"; readonly xUserId: XUserId }
  | { readonly scope: "post"; readonly postId: XPostId }

function Entry({ entry }: { readonly entry: MemoryEntry }) {
  const run = useMemoryMove()
  const edit = useCallback(
    (text: string, data?: MemoryData) =>
      run(
        { _tag: "Update", id: entry.id, changes: data === undefined ? { text } : { text, data } },
        "Couldn't save it"
      ),
    [entry.id, run]
  )
  const retire = useCallback(() => run({ _tag: "Retire", id: entry.id }, "Couldn't retire it"), [entry.id, run])
  const accept = useCallback(() => run({ _tag: "Accept", id: entry.id }, "Couldn't accept it"), [entry.id, run])
  const reject = useCallback(
    (why?: string) =>
      run({ _tag: "Reject", id: entry.id, ...(why === undefined ? {} : { why }) }, "Couldn't turn it down"),
    [entry.id, run]
  )
  const editThenAccept = useCallback(async (text: string) => {
    if (await run({ _tag: "Update", id: entry.id, changes: { text } }, "Couldn't save it")) await accept()
  }, [accept, entry.id, run])
  return entry.status === "proposed" || entry.retireProposal !== null ?
    <ProposalRow entry={entry} onAccept={accept} onEdit={editThenAccept} onReject={reject} /> :
    <MemoryRow entry={entry} onEdit={edit} onRetire={retire} />
}

/** A person's circle and reply rule, as selects that write them to memory. */
function Standing({ xUserId, entries }: { readonly xUserId: XUserId; readonly entries: ReadonlyArray<MemoryEntry> }) {
  const run = useMemoryMove()
  const circles = entries.filter((entry) => entry.status === "active" && entry.data?._tag === "circle")
  const rule = entries.find((entry) => entry.status === "active" && entry.data?._tag === "reply")
  const circle = circles[0]?.data?._tag === "circle" ? circles[0].data.name : "none"
  const reply = rule?.data?._tag === "reply" ? rule.data.rule : "always"

  const pickCircle = useCallback(async (event: ChangeEvent<HTMLSelectElement>) => {
    const name = event.target.value
    // One circle at a time here: the old ones retire before the new one is written.
    for (const old of circles) await run({ _tag: "Retire", id: old.id }, "Couldn't change the circle")
    if (name === "none") return
    await run({
      _tag: "Write",
      input: {
        scope: "person",
        person: xUserId,
        kind: "fact",
        field: "circle",
        data: { _tag: "circle", name },
        text: `In the ${name} circle.`,
        source: "owner"
      }
    }, "Couldn't change the circle")
  }, [circles, run, xUserId])
  const pickRule = useCallback((event: ChangeEvent<HTMLSelectElement>) => {
    const picked = RULES.find(([value]) => value === event.target.value)
    if (picked === undefined) return
    void run({
      _tag: "Write",
      input: {
        scope: "person",
        person: xUserId,
        kind: "preference",
        field: "reply",
        data: { _tag: "reply", rule: picked[0] },
        text: `${picked[1]}.`,
        source: "owner"
      }
    }, "Couldn't change the reply rule")
  }, [run, xUserId])

  return (
    <div className="grid grid-cols-2 gap-2">
      <label className="flex flex-col gap-1 text-[13px] leading-[18px] font-semibold text-fg-muted">
        Circle
        <NativeSelect size="sm" value={circle} onChange={pickCircle}>
          <NativeSelectOption value="none">None</NativeSelectOption>
          {CIRCLES.map((name) => <NativeSelectOption key={name} value={name}>{name}</NativeSelectOption>)}
          {circle === "none" || CIRCLES.some((name) => name === circle) ?
            null :
            <NativeSelectOption value={circle}>{circle}</NativeSelectOption>}
        </NativeSelect>
      </label>
      <label className="flex flex-col gap-1 text-[13px] leading-[18px] font-semibold text-fg-muted">
        Replies
        <NativeSelect size="sm" value={reply} onChange={pickRule}>
          {RULES.map(([value, label]) => <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>)}
        </NativeSelect>
      </label>
    </div>
  )
}

/** "Add a note": a fact the owner writes about the person or post, active at once. */
function AddNote({ target }: { readonly target: MemoryTarget }) {
  const run = useMemoryMove()
  const [text, setText] = useState("")
  const write = useCallback((event: ChangeEvent<HTMLTextAreaElement>) => setText(event.target.value), [])
  const add = useCallback(async () => {
    const note = text.trim()
    if (note === "") return
    const about = target.scope === "person" ? { person: target.xUserId } : { post: target.postId }
    const added = await run(
      { _tag: "Write", input: { scope: target.scope, ...about, kind: "fact", text: note, source: "owner" } },
      "Couldn't add the note"
    )
    if (added) setText("")
  }, [run, target, text])
  return (
    <div className="flex flex-col gap-2">
      <Textarea
        aria-label="Add a note"
        value={text}
        onChange={write}
        maxLength={500}
        placeholder="Add a note your agent will read"
        className="min-h-[64px] text-[14px] leading-5"
      />
      <Button size="sm" variant="secondary" disabled={text.trim() === ""} onClick={add} className="self-end">
        Add a note
      </Button>
    </div>
  )
}

/**
 * One person's or post's memory, editable in place: each entry (proposals with Accept, Edit and Reject), a person's
 * circle and reply rule, and a note to add. People, Library and Growth's post page show it, passed in by their routes.
 */
export function MemorySection(props: MemoryTarget) {
  const id = props.scope === "person" ? props.xUserId : props.postId
  const target = useMemo(
    (): MemoryTarget =>
      props.scope === "person" ? { scope: "person", xUserId: id as XUserId } : { scope: "post", postId: id as XPostId },
    [id, props.scope]
  )
  const filters = useMemo(
    (): MemoryFilters =>
      target.scope === "person" ? { scope: "person", person: target.xUserId } : { scope: "post", post: target.postId },
    [target]
  )
  const entries = useAtomValue(memoryListAtom(filters))
  const all = AsyncResult.isSuccess(entries) ? entries.value.items : NO_ENTRIES
  const shown = all.filter((entry) => entry.data?._tag !== "circle" && entry.data?._tag !== "reply")
  return (
    <section aria-label="Memory" className="flex flex-col gap-3">
      <h2 className="text-[15px] leading-5 font-semibold text-fg">Memory</h2>
      {target.scope === "person" ? <Standing xUserId={target.xUserId} entries={all} /> : null}
      {shown.length === 0 ?
        (
          <p className="text-[14px] leading-5 text-fg-muted">
            Nothing remembered yet. What you or your agent note shows here.
          </p>
        ) :
        <div className="flex flex-col">{shown.map((entry) => <Entry key={entry.id} entry={entry} />)}</div>}
      <AddNote target={target} />
    </section>
  )
}
