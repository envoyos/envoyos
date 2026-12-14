import { Button } from "@envoyos/ui/button"
import { useState } from "react"
import { useScreen } from "../../../hooks/useScreen.ts"
import { providerNeedsAttention } from "../model/providerStatus.ts"

/** @internal */
export function ProviderChecks() {
  const { rows } = useScreen()
  const [issues, setIssues] = useState(false)
  if (!rows.length) return <p className="p-5 text-fg-muted">No providers reported.</p>
  const failed = rows.filter(providerNeedsAttention)
  return (
    <section className="mx-auto grid max-w-5xl gap-3 p-3 @min-[720px]:p-6">
      <header className="flex items-center gap-2 flex-wrap">
        <div className="mr-auto">
          <h2 className="font-medium">Infrastructure</h2>
          <p className="mt-1 text-xs text-fg-muted">Provider choices come from the server environment.</p>
        </div>
        <Button
          variant={issues ? "secondary" : "ghost"}
          size="sm"
          aria-pressed={issues}
          onClick={() => setIssues(!issues)}
        >
          Needs attention ({failed.length})
        </Button>
      </header>
      <ul className="rounded-lg border border-hairline divide-y divide-hairline">
        {(issues ? failed : rows).map((row) => {
          const status = String(row.status)
          return (
            <li
              key={String(row.name)}
              className="grid grid-cols-[minmax(0,1fr)_auto] wrap-anywhere items-center gap-x-3 gap-y-1 px-4 py-3 @min-[680px]:grid-cols-[1fr_8rem_1.4fr_8rem]"
            >
              <span className="font-medium">{String(row.name)}</span>
              <span className="font-mono text-xs text-fg-muted">{String(row.provider)}</span>
              <span className="text-xs text-fg-muted wrap-anywhere">{String(row.detail)}</span>
              <span className="flex items-center gap-1.5 text-xs @min-[680px]:justify-self-end">
                <span
                  className={"size-1.5 rounded-full " + (providerNeedsAttention(row)
                    ? "bg-warning"
                    : status === "Connected"
                    ? "bg-teal-500"
                    : status === "Off"
                    ? "bg-icon-muted"
                    : "bg-sky-500")}
                />
                {status}
              </span>
            </li>
          )
        })}
        {issues && !failed.length && <li className="p-4 text-fg-muted">No issues detected by these checks.</li>}
      </ul>
      <p className="text-xs text-fg-muted">
        Connected means a read check succeeded. Configured checks required settings only. No test messages are sent.
      </p>
    </section>
  )
}
