import { AppLink } from "../../../components/RecordLinks.tsx"
import { ResourceList } from "../../../components/ResourceList.tsx"
import { Status } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display, keyOf, title } from "../../../lib/records.ts"

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SchedulesScreen() {
  const { href } = useScreen()
  return (
    <ResourceList
      render={(rows) => (
        <div className="px-5">
          {[false, true].map((paused) => {
            const items = rows.filter((row) => !!row.paused === paused)
            if (!items.length) return null
            return (
              <section key={String(paused)}>
                <h3 className="mt-5 mb-3 text-xs text-fg-muted">{paused ? "Paused" : "Enabled"} ({items.length})</h3>
                {items.map((row) => {
                  const rule = row.rule as
                    | { expression?: string; timezone?: string; everyMs?: number; kind?: string }
                    | undefined
                  return (
                    <div
                      className="relative grid gap-2 border-t border-hairline px-2 py-4 hover:bg-hover @min-[690px]:grid-cols-[1fr_1fr_190px]"
                      key={keyOf(row)}
                    >
                      <div>
                        <a
                          data-record=""
                          href={href("schedules", keyOf(row))}
                          className="font-medium after:absolute after:inset-0"
                        >
                          {title(row)}
                        </a>
                        <p className="text-xs text-fg-muted">{row.app != null && <AppLink app={String(row.app)} />}</p>
                      </div>
                      <div>
                        <code className="text-xs">
                          {rule?.expression ??
                            (rule?.everyMs ? "Every " + display("everyMs", rule.everyMs) : rule?.kind ?? "")}
                        </code>
                        <p className="text-xs text-fg-muted">{String(rule?.timezone ?? row.timezone ?? "")}</p>
                      </div>
                      <div>
                        {paused ? <Status row={row} /> : (
                          <>
                            <p className="text-xs text-fg-muted">Next run (local)</p>
                            {display("nextAt", row.nextAt)}
                          </>
                        )}
                      </div>
                    </div>
                  )
                })}
              </section>
            )
          })}
        </div>
      )}
    />
  )
}
