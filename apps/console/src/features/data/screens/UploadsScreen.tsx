/**
 * In-flight reservations and recent processing attempts, without exposing file contents.
 * @stability unstable
 * @since 0.0.1
 */
import { AppLabel } from "@envoyos/react-host/AppLabel"
import { Button } from "@envoyos/ui/button"
import {
  ActivityIcon,
  ChevronRightIcon,
  CircleAlertIcon,
  CloudUpload,
  FileTextIcon,
  ImageIcon,
  ListIcon,
  ScanIcon,
  SearchIcon,
  ShieldCheckIcon
} from "@envoyos/ui/icons"
import { SearchField } from "@envoyos/ui/input"
import { useState } from "react"

import { Inspector } from "../../../components/Inspector.tsx"
import { Status } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { bytes } from "../../../lib/collection.ts"
import { display, type Entry, humanize, keyOf, title } from "../../../lib/records.ts"

function activity(row: Entry) {
  const transfer = row.section !== "Processing"
  const name = transfer
    ? title(row)
    : row.kind === "ocr"
    ? "OCR"
    : row.kind === "pdf"
    ? "PDF rendering"
    : humanize(title(row))
  const Icon = transfer
    ? CloudUpload
    : row.kind === "ocr"
    ? ScanIcon
    : row.kind === "thumbnail"
    ? ImageIcon
    : row.kind === "scan"
    ? ShieldCheckIcon
    : FileTextIcon
  const attention = !transfer && (row.state === "retry" || row.state === "rejected" || row.state === "failed")
  const detail = transfer ? "File upload" : String(row.implementation) + " v" + String(row.version)
  return { row, name, Icon, transfer, attention, detail }
}

/** @internal */
export function UploadsScreen() {
  const screen = useScreen()
  const [filter, setFilter] = useState("All")
  const [search, setSearch] = useState("")
  const { selected, rows, href } = screen
  if (selected) return <Inspector key={screen.view.id} fullPage {...screen} row={selected} />

  const query = search.trim().toLowerCase()
  const items = rows.map(activity)
  const matches = items.filter(({ row, name, detail }) =>
    !query || [name, detail, row.app, row.state, row.kind].join(" ").toLowerCase().includes(query)
  )
  const transfers = matches.filter((item) => item.transfer)
  const jobs = matches.filter((item) => !item.transfer)
  const reserved = transfers.reduce((sum, { row }) => sum + Number(row.bytes), 0)
  const filters = [
    { name: "All", Icon: ListIcon, items: matches, empty: "No uploads yet." },
    { name: "Transfers", Icon: CloudUpload, items: transfers, empty: "No pending transfers." },
    { name: "Processing", Icon: ActivityIcon, items: jobs, empty: "No processing jobs yet." },
    {
      name: "Needs attention",
      Icon: CircleAlertIcon,
      items: jobs.filter((item) => item.attention),
      empty: "No jobs need attention."
    }
  ]
  const active = filters.find(({ name }) => filter === name) ?? filters[0]
  const transferCount = items.filter((item) => item.transfer).length

  return (
    <section aria-label="Upload activity" className="grid min-w-0 gap-3 px-3 py-4 @min-[720px]:px-[22px]">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Filter uploads"
          className="grid w-full grid-cols-[1fr_auto] gap-1 @min-[540px]:flex @min-[540px]:w-auto @min-[540px]:flex-wrap"
        >
          {filters.map(({ name, Icon, items }) => (
            <Button
              key={name}
              size="md"
              variant="ghost"
              aria-pressed={filter === name}
              onClick={() => setFilter(name)}
              className="justify-start text-fg-muted pointer-coarse:h-11 @max-[360px]:px-1.5 @max-[360px]:[&_svg]:hidden aria-pressed:bg-selected aria-pressed:text-ink"
            >
              <Icon className={name === "Needs attention" && items.length ? "text-warning-fg" : ""} />
              {name}
              <span className="text-xs text-fg-muted tabular-nums">{items.length}</span>
            </Button>
          ))}
        </div>
        <SearchField
          className="w-full @min-[840px]:w-60"
          value={search}
          onValueChange={setSearch}
          aria-label="Search uploads"
          placeholder="Search uploads"
        />
      </header>
      <div className="min-w-0 overflow-hidden rounded-xl border border-hairline">
        {active.items.length > 0 ?
          (
            <ul className="divide-y divide-hairline text-xs text-fg-muted tabular-nums @min-[840px]:[--columns:minmax(0,2fr)_minmax(0,1fr)_minmax(7rem,1fr)_6rem_10rem_1rem]">
              <li
                aria-hidden="true"
                className="hidden grid-cols-(--columns) gap-4 bg-panel px-4 py-2 font-medium @min-[840px]:grid"
              >
                <span>File or operation</span>
                <span>Application</span>
                <span>Status</span>
                <span className="text-end">Size</span>
                <span className="text-end">Updated</span>
              </li>
              {active.items.map(({ row, name, detail, Icon, transfer, attention }) => (
                <li key={keyOf(row)}>
                  <a
                    href={href("uploads", keyOf(row))}
                    className="focus-ring grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 p-3 hover:bg-hover focus-visible:-outline-offset-2 @min-[840px]:grid-cols-(--columns) @min-[840px]:gap-4 @min-[840px]:px-4"
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span
                        className={"grid size-9 shrink-0 place-items-center rounded-lg " + (transfer
                          ? "bg-accent-solid/10 text-accent"
                          : attention
                          ? "bg-warning-solid/10 text-warning-fg"
                          : "bg-field text-icon")}
                      >
                        <Icon size={18} />
                      </span>
                      <span className="grid min-w-0 gap-0.5">
                        <span className="truncate text-[13px] font-medium text-fg">{name}</span>
                        <span className="wrap-anywhere">
                          {transfer ? "Expires " + display("expires", row.expires) : detail}
                        </span>
                      </span>
                    </span>
                    <span className="min-w-0 max-w-32 justify-self-end truncate @min-[840px]:max-w-full @min-[840px]:justify-self-start">
                      <AppLabel app={String(row.app)} />
                    </span>
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <Status row={row} />
                      {Number(row.attempts) > 1 && <span>{String(row.attempts)} attempts</span>}
                    </span>
                    <span className="text-end">{bytes(Number(row.bytes))}</span>
                    <span className="col-span-full @min-[840px]:col-span-1 @min-[840px]:text-end">
                      <span className="sr-only">{transfer ? "Created " : "Updated "}</span>
                      {display("updated", row.updated ?? row.created)}
                    </span>
                    <ChevronRightIcon size={15} className="hidden text-icon rtl:rotate-180 @min-[840px]:block" />
                  </a>
                </li>
              ))}
            </ul>
          ) :
          (
            <div role="status" className="flex flex-col items-center gap-2 px-4 py-10 text-center">
              {query ? <SearchIcon size={20} className="text-icon" /> : <active.Icon size={20} className="text-icon" />}
              <p className="font-medium">
                {query ? "No matching uploads." : active.empty}
              </p>
            </div>
          )}
      </div>
      {transfers.length > 1 && reserved > 0 && (filter === "All" || filter === "Transfers") && (
        <p className="text-xs text-fg-muted">{bytes(reserved)} reserved for pending uploads</p>
      )}
      {transferCount === 100 && <p className="text-xs text-fg-muted">Showing the latest 100 transfers.</p>}
      {items.length - transferCount === 100 && <p className="text-xs text-fg-muted">Showing the latest 100 jobs.</p>}
    </section>
  )
}
