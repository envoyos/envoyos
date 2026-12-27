/**
 * Uploads and processing jobs, filtered by kind and searched by name, without exposing file contents.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { ActivityIcon, CircleAlertIcon, CloudUpload, ListIcon, SearchIcon } from "@envoyos/ui/icons"
import { SearchField } from "@envoyos/ui/search-field"
import { useState } from "react"

import { EmptyState } from "../../../components/EmptyState.tsx"
import { PageColumn, PageHeader } from "../../../components/PageHeader.tsx"
import { matchesUpload, needsAttention, type Upload } from "../model/uploadActivity.ts"
import { UploadTable } from "./UploadTable.tsx"

/**
 * Filter and search one page of uploads.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function UploadActivityList({ rows }: { rows: ReadonlyArray<Upload> }) {
  const format = useFormat()
  const [filter, setFilter] = useState("All")
  const [search, setSearch] = useState("")

  if (!rows.length) {
    return <EmptyState icon={<CloudUpload />} title="No uploads yet" body="Files you add in your apps show up here." />
  }

  const query = search.trim().toLowerCase()
  const matches = rows.filter((row) => !query || matchesUpload(row, query))
  const transfers = matches.filter((row) => row.section === "Transfer")
  const jobs = matches.filter((row) => row.section === "Processing")
  const reserved = transfers.reduce((sum, row) => sum + row.bytes, 0)
  const filters = [
    { name: "All", Icon: ListIcon, items: matches, empty: "No uploads yet." },
    { name: "Uploading", Icon: CloudUpload, items: transfers, empty: "Nothing is uploading." },
    { name: "Processing", Icon: ActivityIcon, items: jobs, empty: "No processing yet." },
    {
      name: "Needs attention",
      Icon: CircleAlertIcon,
      items: jobs.filter(needsAttention),
      empty: "Nothing needs attention."
    }
  ]
  const active = filters.find(({ name }) => filter === name) ?? filters[0]

  return (
    <PageColumn kind="list" role="region" aria-label="Upload activity" className="grid grid-cols-1 gap-3 pb-4">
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
          className="-mx-3 flex min-w-0 gap-1 overflow-x-auto px-3 @min-[720px]:mx-0 @min-[720px]:px-0"
        >
          {filters.map(({ name, Icon, items }) => (
            <Button
              key={name}
              variant="ghost"
              aria-pressed={filter === name}
              onClick={() => setFilter(name)}
              className="shrink-0 text-fg-muted aria-pressed:bg-selected aria-pressed:text-ink"
            >
              <Icon className={name === "Needs attention" && items.length ? "text-warning-fg" : ""} />
              {name}
              <span className="text-xs text-fg-muted tabular-nums">{items.length}</span>
            </Button>
          ))}
        </div>
      </PageHeader>
      {active.items.length > 0 ?
        <UploadTable rows={active.items} /> :
        (
          <div role="status" className="grid justify-items-center gap-2 py-16 text-[13px] text-fg-muted">
            {query ? <SearchIcon size={20} className="text-icon" /> : <active.Icon size={20} className="text-icon" />}
            <p>{query ? "No matching uploads." : active.empty}</p>
          </div>
        )}
      {transfers.length > 1 && reserved > 0 && (filter === "All" || filter === "Uploading") && (
        <p className="px-1 text-xs text-fg-muted">{format.bytes(reserved)} held for uploads in progress</p>
      )}
    </PageColumn>
  )
}
