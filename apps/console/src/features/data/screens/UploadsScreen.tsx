/**
 * In-flight reservations and recent processing attempts, without exposing file contents.
 * @stability unstable
 * @since 0.0.1
 */
import { AppLabel } from "@envoyos/react-host/AppLabel"
import { Inspector } from "../../../components/Inspector.tsx"
import { StatGrid } from "../../../components/StatGrid.tsx"
import { Status } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { bytes } from "../../../lib/collection.ts"
import { display, type Entry, humanize, keyOf, title } from "../../../lib/records.ts"

function Activity({ jobs, items }: { jobs: boolean; items: ReadonlyArray<Entry> }) {
  const { href } = useScreen()
  return (
    <section className="mx-3 @min-[720px]:mx-[22px] mb-6">
      <h2 className="font-medium mb-3">{jobs ? "Recent processing jobs" : "Pending transfers"}</h2>
      <div className="overflow-auto rounded-lg border border-hairline">
        {items.length === 0 ?
          (
            <p className="p-4 text-xs text-fg-muted">
              {jobs ? "No processing jobs recorded." : "No unfinished transfers."}
            </p>
          ) :
          (
            <table
              data-stack=""
              className="text-left whitespace-nowrap w-full text-xs text-fg-muted tabular-nums [&_th]:font-medium [&_th]:px-3 [&_th]:py-2 [&_td]:px-3 [&_td]:py-3"
            >
              <thead className="bg-panel">
                <tr>
                  <th>{jobs ? "Operation" : "File"}</th>
                  <th>Application</th>
                  <th>Status</th>
                  <th>{jobs ? "Input" : "Reserved"}</th>
                  {jobs && <th>Attempts</th>}
                  <th>{jobs ? "Updated" : "Expires"}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((row) => (
                  <tr key={keyOf(row)} className="relative border-t border-hairline hover:bg-hover">
                    <td className="text-fg font-medium text-[13px]">
                      <a
                        href={href("uploads", keyOf(row))}
                        className="focus-ring block max-w-64 truncate after:absolute after:inset-0"
                      >
                        {jobs
                          ? (row.kind === "ocr"
                            ? "OCR"
                            : row.kind === "pdf"
                            ? "PDF rendering"
                            : humanize(title(row)))
                          : title(row)}
                      </a>
                      {jobs && (
                        <span className="text-xs font-normal text-fg-muted">
                          {String(row.implementation)} v{String(row.version)}
                        </span>
                      )}
                    </td>
                    <td data-label="Application">
                      <AppLabel app={String(row.app)} />
                    </td>
                    <td data-label="Status">
                      <Status row={row} />
                    </td>
                    <td data-label={jobs ? "Input" : "Reserved"}>{bytes(Number(row.bytes))}</td>
                    {jobs && <td data-label="Attempts">{String(row.attempts)}</td>}
                    <td data-label={jobs ? "Updated" : "Expires"}>
                      {jobs ? display("updated", row.updated ?? row.created) : display("expires", row.expires)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
      </div>
      {items.length === 100 && <p className="mt-2 text-xs text-fg-muted">Showing the latest 100 records.</p>}
    </section>
  )
}

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function UploadsScreen() {
  const screen = useScreen()
  const { selected, rows } = screen
  if (selected) return <Inspector key={screen.view.id} fullPage {...screen} row={selected} />
  const transfers = rows.filter((row) => row.section !== "Processing")
  const jobs = rows.filter((row) => row.section === "Processing")
  return (
    <>
      <StatGrid
        items={[
          { name: "Pending transfers", value: transfers.length },
          { name: "Reserved", value: bytes(transfers.reduce((sum, row) => sum + Number(row.bytes), 0)) },
          { name: "Processing jobs", value: jobs.length },
          {
            name: "Needs attention",
            value: jobs.filter((row) => row.state === "retry" || row.state === "rejected").length
          }
        ]}
      />
      <Activity jobs={false} items={transfers} />
      <Activity jobs items={jobs} />
    </>
  )
}
