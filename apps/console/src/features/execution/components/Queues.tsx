/**
 * Active execution lanes.
 * @stability unstable
 * @since 0.0.1
 */
import { Progress } from "@envoyos/ui/progress"
import { AppLink } from "../../../components/RecordLinks.tsx"
import { Status } from "../../../components/Status.tsx"
import { type Entry, keyOf, state, title } from "../../../lib/records.ts"

/**
 * Separate work waiting on capacity from the jobs already executing.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Queues({ rows, link }: { rows: ReadonlyArray<Entry>; link: (id: string) => string }) {
  function lane(row: Entry) {
    const status = state(row)
    if (status === "running" || status === "dispatching") return "In progress"
    return status === "retrying" ? "Retrying" : "Waiting"
  }

  return (
    <div className="grid items-start gap-4 p-3 @min-[740px]:grid-cols-3 @min-[740px]:px-6">
      {["Waiting", "In progress", "Retrying"].map((label) => {
        const items = rows.filter((row) => lane(row) === label)

        return (
          <section key={label} className="min-w-0">
            <h2 className="mb-2 flex gap-2 font-medium">
              {label}
              <span className="text-fg-muted">{items.length}</span>
            </h2>
            {items.length === 0 && (
              <p className="rounded-lg border border-dashed border-hairline p-4 text-xs text-fg-muted">No runs</p>
            )}
            {items.map((row) => (
              <div
                key={keyOf(row)}
                className="relative mb-2 grid gap-2 rounded-lg border border-hairline bg-panel/50 p-3 hover:bg-hover"
              >
                <div className="flex items-center justify-between gap-2 text-xs text-fg-muted">
                  <span className="truncate">{row.app ? <AppLink app={String(row.app)} /> : keyOf(row)}</span>
                  <Status row={row} />
                </div>
                <a data-record="" href={link(keyOf(row))} className="truncate font-medium after:absolute after:inset-0">
                  {title(row)}
                </a>
                {typeof row.progress === "number" && row.progress >= 0 && row.progress <= 100 && (
                  <Progress
                    aria-label={title(row)}
                    max={100}
                    value={row.progress}
                    className="w-full"
                    size="sm"
                  />
                )}
              </div>
            ))}
          </section>
        )
      })}
    </div>
  )
}
