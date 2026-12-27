/**
 * What the server last saw of one running app: its database, sign-in, jobs and latest log lines.
 * @stability unstable
 * @since 0.0.1
 */
import type { DiagnosticsHost } from "@envoyos/protocol/DiagnosticsHost"
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@envoyos/ui/dialog"
import { useFormat } from "@envoyos/ui/format-provider"

import { Detail } from "../../../components/Facts.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { humanize } from "../../../lib/humanize.ts"
import { whenPhrase } from "../../../lib/whenPhrase.ts"
import { severityKind } from "../../observability/model/severity.ts"

type AppReport = (typeof DiagnosticsHost.Type)["apps"][number]

/**
 * The health dialog of one app. The log lines are classified on the server, their text never leaves it.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AppHealthDialog({ name, report, close }: { name: string; report: AppReport; close: () => void }) {
  const format = useFormat()
  const { sample, logs = [], attempts } = report
  const now = Date.now()

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <DialogContent className="sm:w-[440px]">
        <DialogHeader>
          <DialogTitle>{name} health</DialogTitle>
          <DialogDescription>
            {sample ? "Checked " + whenPhrase(sample.sampledAt, format) + "." : "The app hasn’t reported yet."}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="grid grid-cols-1 gap-5 text-[13px]">
          {sample && (
            <dl className="grid gap-2.5">
              <Detail label="Database">
                <StatusValue name={sample.database} />
              </Detail>
              <Detail label="Connections">
                {sample.used} of {sample.max}
                {!!sample.poolPending && ", " + sample.poolPending + " waiting"}
              </Detail>
              <Detail label="Sign-in">
                <StatusValue name={sample.issuer} />
              </Detail>
              <Detail label="Jobs">
                <StatusValue name={sample.worker} />
              </Detail>
              {sample.ai && (
                <Detail label="AI">
                  <StatusValue name={sample.ai} />
                </Detail>
              )}
              {sample.storage && (
                <Detail label="Files">
                  <StatusValue name={sample.storage} />
                </Detail>
              )}
              <Detail label="Last ready">{sample.lastSuccess ? format.when(sample.lastSuccess, now) : "Never"}</Detail>
              <Detail label="Restarts">{attempts}</Detail>
            </dl>
          )}
          <section className="grid gap-2">
            <h3 className="font-medium text-ink">Latest log lines</h3>
            {logs.length === 0
              ? <p className="text-fg-muted">Nothing in the past hour</p>
              : (
                <ul className="max-h-52 divide-y divide-divider overflow-auto rounded-lg bg-field px-3 shadow-hairline">
                  {logs.map((entry, index) => (
                    <li key={entry.at + ":" + index} className="flex items-center gap-3 py-2">
                      <StatusValue name={entry.level} kind={severityKind(entry.level)} />
                      <span className="min-w-0 truncate text-fg-muted">{humanize(entry.topic)}</span>
                      <time className="ml-auto shrink-0 text-xs text-fg-muted tabular-nums">
                        {format.when(entry.at, now)}
                      </time>
                    </li>
                  ))}
                </ul>
              )}
          </section>
        </DialogBody>
      </DialogContent>
    </Dialog>
  )
}
