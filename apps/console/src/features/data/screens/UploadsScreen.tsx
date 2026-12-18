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
  ScanIcon,
  ShieldCheckIcon
} from "@envoyos/ui/icons"
import { useState } from "react"
import { Inspector } from "../../../components/Inspector.tsx"
import { Status } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { bytes } from "../../../lib/collection.ts"
import { display, type Entry, humanize, keyOf, title } from "../../../lib/records.ts"

function Processing({ items }: { items: ReadonlyArray<Entry> }) {
  const { href } = useScreen()
  const [attention, setAttention] = useState(false)
  const issues = items.filter((row) => row.state === "retry" || row.state === "rejected" || row.state === "failed")
  const visible = attention ? issues : items

  return (
    <section>
      <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-medium">
          <ActivityIcon size={16} className="text-icon" />Processing jobs<span className="text-xs text-fg-muted">
            {items.length}
          </span>
        </h2>
        {(issues.length > 0 || attention) && (
          <Button
            size="sm"
            variant={attention ? "secondary" : "ghost"}
            aria-pressed={attention}
            onClick={() => setAttention(!attention)}
            className="text-warning-fg"
          >
            <CircleAlertIcon />Needs attention ({issues.length})
          </Button>
        )}
      </header>
      <div className="overflow-auto rounded-xl border border-hairline">
        {visible.length === 0 ?
          (
            <p className="p-4 text-xs text-fg-muted">
              {attention ? "No jobs need attention." : "No processing jobs yet."}
            </p>
          ) :
          (
            <table
              data-stack=""
              className="text-left whitespace-nowrap w-full text-xs text-fg-muted tabular-nums [&_th]:font-medium [&_th]:px-4 [&_th]:py-2 [&_td]:px-4 [&_td]:py-3"
            >
              <thead className="bg-panel">
                <tr>
                  <th>Operation</th>
                  <th>Application</th>
                  <th>Status</th>
                  <th>Input</th>
                  <th>Attempts</th>
                  <th>Updated</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((row) => {
                  const Icon = row.kind === "ocr"
                    ? ScanIcon
                    : row.kind === "thumbnail"
                    ? ImageIcon
                    : row.kind === "scan"
                    ? ShieldCheckIcon
                    : FileTextIcon
                  return (
                    <tr key={keyOf(row)} className="relative border-t border-hairline hover:bg-hover">
                      <td>
                        <a
                          href={href("uploads", keyOf(row))}
                          className="focus-ring flex items-center gap-3 after:absolute after:inset-0"
                        >
                          <Icon size={17} className="text-icon" />
                          <span className="grid gap-0.5">
                            <span className="text-[13px] font-medium text-fg">
                              {row.kind === "ocr" ? "OCR" : row.kind === "pdf" ? "PDF rendering" : humanize(title(row))}
                            </span>
                            <span>{String(row.implementation)} v{String(row.version)}</span>
                          </span>
                        </a>
                      </td>
                      <td data-label="Application">
                        <AppLabel app={String(row.app)} />
                      </td>
                      <td data-label="Status">
                        <Status row={row} />
                      </td>
                      <td data-label="Input">{bytes(Number(row.bytes))}</td>
                      <td data-label="Attempts">{String(row.attempts)}</td>
                      <td data-label="Updated">{display("updated", row.updated ?? row.created)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
      </div>
      {items.length === 100 && <p className="mt-2 text-xs text-fg-muted">Showing the latest 100 jobs.</p>}
    </section>
  )
}

/** @internal */
export function UploadsScreen() {
  const screen = useScreen()
  const { selected, rows, href } = screen
  if (selected) return <Inspector key={screen.view.id} fullPage {...screen} row={selected} />

  const transfers = rows.filter((row) => row.section !== "Processing")
  const jobs = rows.filter((row) => row.section === "Processing")
  const reserved = transfers.reduce((sum, row) => sum + Number(row.bytes), 0)

  return (
    <div className="grid gap-6 px-3 py-4 @min-[720px]:px-[22px]">
      <section>
        <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-medium">
            <CloudUpload size={16} className="text-icon" />Pending transfers<span className="text-xs text-fg-muted">
              {transfers.length}
            </span>
          </h2>
          {reserved > 0 && <span className="text-xs text-fg-muted">{bytes(reserved)} reserved</span>}
        </header>
        <div className="divide-y divide-hairline overflow-hidden rounded-xl border border-hairline">
          {!transfers.length && <p className="p-4 text-xs text-fg-muted">No pending transfers.</p>}
          {transfers.map((row) => (
            <a
              key={keyOf(row)}
              href={href("uploads", keyOf(row))}
              className="focus-ring grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 p-4 text-xs text-fg-muted hover:bg-hover @min-[680px]:grid-cols-[minmax(0,1.4fr)_1fr_1fr_1fr_auto]"
            >
              <span className="grid min-w-0 gap-1">
                <span className="truncate text-[13px] font-medium text-fg">{title(row)}</span>
                <AppLabel app={String(row.app)} />
              </span>
              <Status row={row} />
              <span className="tabular-nums">{bytes(Number(row.bytes))}</span>
              <span>Expires {display("expires", row.expires)}</span>
              <ChevronRightIcon size={15} className="hidden @min-[680px]:block" />
            </a>
          ))}
        </div>
        {transfers.length === 100 && <p className="mt-2 text-xs text-fg-muted">Showing the latest 100 transfers.</p>}
      </section>
      <Processing items={jobs} />
    </div>
  )
}
