/**
 * Transfers and processing jobs, filtered by kind and searched by name, without exposing file contents.
 * @stability unstable
 * @since 0.0.1
 */
import { AppLabel } from "@envoyos/react-host/AppLabel"
import { Button } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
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
import { SearchField } from "@envoyos/ui/search-field"
import { useState } from "react"

import { PageColumn, PageHeader } from "../../../components/PageHeader.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display } from "../../../lib/displayValue.ts"
import { activityDetail, activityName, needsAttention, type Upload } from "../model/uploadActivity.ts"

function activity(row: Upload) {
  const Icon = row.section === "Transfer"
    ? CloudUpload
    : row.kind === "ocr"
    ? ScanIcon
    : row.kind === "thumbnail"
    ? ImageIcon
    : row.kind === "scan"
    ? ShieldCheckIcon
    : FileTextIcon

  return {
    row,
    name: activityName(row),
    Icon,
    transfer: row.section === "Transfer",
    attention: needsAttention(row),
    detail: activityDetail(row)
  }
}

/**
 * Filter and search one page of uploads.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function UploadActivityList({ rows }: { rows: ReadonlyArray<Upload> }) {
  const format = useFormat()
  const { href } = useScreen()
  const [filter, setFilter] = useState("All")
  const [search, setSearch] = useState("")

  const query = search.trim().toLowerCase()
  const items = rows.map(activity)
  const matches = items.filter(({ row, name, detail }) =>
    !query ||
    [name, detail, row.app, row.state, row.section === "Processing" ? row.kind : ""].join(" ").toLowerCase().includes(
      query
    )
  )
  const transfers = matches.filter((item) => item.transfer)
  const jobs = matches.filter((item) => !item.transfer)
  const reserved = transfers.reduce((sum, { row }) => sum + row.bytes, 0)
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

  return (
    <PageColumn kind="list" role="region" aria-label="Upload activity" className="grid gap-3 pb-4">
      <PageHeader
        actions={
          <SearchField
            className="w-full @min-[840px]:w-60"
            value={search}
            onValueChange={setSearch}
            aria-label="Search uploads"
            placeholder="Search uploads"
          />
        }
      >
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
      </PageHeader>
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
                <li key={row.id}>
                  <a
                    href={href("uploads", row.id)}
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
                          {row.section === "Transfer" ? "Expires " + display("expires", row.expires, format) : detail}
                        </span>
                      </span>
                    </span>
                    <span className="min-w-0 max-w-32 justify-self-end truncate @min-[840px]:max-w-full @min-[840px]:justify-self-start">
                      <AppLabel app={row.app} />
                    </span>
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <StatusValue name={row.state} />
                      {row.section === "Processing" && row.attempts > 1 && <span>{row.attempts} attempts</span>}
                    </span>
                    <span className="text-end">{format.bytes(row.bytes)}</span>
                    <span className="col-span-full @min-[840px]:col-span-1 @min-[840px]:text-end">
                      <span className="sr-only">{transfer ? "Created " : "Updated "}</span>
                      {display("updated", row.section === "Transfer" ? row.created : row.updated, format)}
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
        <p className="text-xs text-fg-muted">{format.bytes(reserved)} reserved for pending uploads</p>
      )}
    </PageColumn>
  )
}
