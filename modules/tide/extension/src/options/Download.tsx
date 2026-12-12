import { Alert } from "@envoyos/tide-ui/alert"
import { Button } from "@envoyos/tide-ui/button"
import { Field, FieldLabel } from "@envoyos/tide-ui/field"
import { Input } from "@envoyos/tide-ui/input"
import { NativeSelect, NativeSelectOption } from "@envoyos/tide-ui/native-select"
import { SegmentedControl, SegmentedControlItem } from "@envoyos/tide-ui/segmented-control"
import * as Effect from "effect/Effect"
import * as ManagedRuntime from "effect/ManagedRuntime"
import { DownloadIcon } from "lucide-react"
import { type ChangeEvent, useCallback, useState } from "react"
import { Archive, type ArchivePosition } from "../archive/Archive.ts"
import { exportFileName, exportRecords } from "../archive/Export.ts"
import { type RangeChoice, rangeOf, type TimeRange } from "../archive/Ranges.ts"
import { offsetAt } from "../shared/Day.ts"
import type { Status } from "../shared/Status.ts"
import { sizeOf } from "../shared/Wording.ts"
import { Section } from "./Section.tsx"

// The archive is read here, in the page, straight from IndexedDB: a large range never passes through messages.
const archive = ManagedRuntime.make(Archive.layer)

const PAGE_RECORDS = 500

async function* pagesOf(range: TimeRange, viewerId: string | null) {
  let after: ArchivePosition | null = null
  do {
    const page = await archive.runPromise(Effect.gen(function*() {
      return yield* (yield* Archive).page({ ...range, viewerId, after, limit: PAGE_RECORDS })
    }))
    yield page.records
    after = page.next
  } while (after !== null)
}

const save = (blob: Blob, name: string) => {
  const url = URL.createObjectURL(blob)
  const link = Object.assign(document.createElement("a"), { href: url, download: name })
  link.click()
  // The browser reads the file after the click returns: the URL stays valid a while.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

const timeOf = (value: string): number | null => {
  const at = new Date(value).getTime()
  return Number.isNaN(at) ? null : at
}

type Outcome = { readonly tone: "success" | "neutral"; readonly message: string }

/** Downloads kept captures as a `.ndjson.gz` file `pnpm preview:record` reads: a range, and one account or all. */
export function Download({ status }: { readonly status: Status }) {
  const [choice, setChoice] = useState<RangeChoice>("today")
  const [from, setFrom] = useState("")
  const [to, setTo] = useState("")
  const [viewerId, setViewerId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [outcome, setOutcome] = useState<Outcome | null>(null)

  // Whether the range can be downloaded doesn't depend on the time: only a custom one can be incomplete.
  const complete = rangeOf(choice, 0, 0, { from: timeOf(from), to: timeOf(to) }) !== undefined

  const download = useCallback(async () => {
    const at = Date.now()
    const chosen = rangeOf(choice, at, offsetAt(at), { from: timeOf(from), to: timeOf(to) })
    if (chosen === undefined) return
    setBusy(true)
    setOutcome(null)
    try {
      const exported = await exportRecords(pagesOf(chosen, viewerId))
      if (exported === undefined) {
        setOutcome({ tone: "neutral", message: "Nothing was kept from then." })
        return
      }
      save(exported.blob, exportFileName(exported.first, exported.last))
      setOutcome({
        tone: "success",
        message: `Saved ${exported.records.toLocaleString()} captures, ${sizeOf(exported.blob.size)}.`
      })
    } finally {
      setBusy(false)
    }
  }, [choice, from, to, viewerId])

  const chooseAccount = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) => setViewerId(event.target.value === "" ? null : event.target.value),
    []
  )
  const pick = useCallback((value: string | null) => {
    if (value === "hour" || value === "today" || value === "all" || value === "custom") setChoice(value)
  }, [])

  return (
    <Section id="download" title="Download">
      <SegmentedControl size="sm" block value={choice} onValueChange={pick} aria-label="Range">
        <SegmentedControlItem value="hour">Last hour</SegmentedControlItem>
        <SegmentedControlItem value="today">Today</SegmentedControlItem>
        <SegmentedControlItem value="all">All</SegmentedControlItem>
        <SegmentedControlItem value="custom">Custom</SegmentedControlItem>
      </SegmentedControl>
      {choice === "custom" && (
        <div className="grid grid-cols-2 gap-3">
          <Field>
            <FieldLabel>From</FieldLabel>
            <Input type="datetime-local" value={from} onValueChange={setFrom} />
          </Field>
          <Field>
            <FieldLabel>To</FieldLabel>
            <Input type="datetime-local" value={to} onValueChange={setTo} />
          </Field>
        </div>
      )}
      {status.handles.length > 0 && (
        <Field>
          <FieldLabel>Account</FieldLabel>
          <NativeSelect value={viewerId ?? ""} onChange={chooseAccount}>
            <NativeSelectOption value="">All accounts</NativeSelectOption>
            {status.handles.map(({ handle, viewerId: id }) => (
              <NativeSelectOption key={id} value={id}>@{handle}</NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
      )}
      {outcome !== null && <Alert tone={outcome.tone}>{outcome.message}</Alert>}
      <div>
        <Button variant="accent" disabled={busy || !complete || status.kept.records === 0} onClick={download}>
          <DownloadIcon />
          {busy ? "Preparing" : "Download"}
        </Button>
      </div>
      {status.kept.records === 0 && (
        <p className="-mt-2 text-[13px] text-fg-muted">
          Nothing is kept here yet. Turn on offline or keep captures above.
        </p>
      )}
    </Section>
  )
}
