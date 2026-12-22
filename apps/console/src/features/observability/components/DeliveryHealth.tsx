/**
 * Accepted and lost telemetry per signal.
 * @stability unstable
 * @since 0.0.1
 */
import type { delivery } from "@envoyos/protocol/Telemetry"
import { useFormat } from "@envoyos/ui/format-provider"

import { display } from "../../../lib/displayValue.ts"
import { humanize } from "../../../lib/humanize.ts"

/**
 * Exported and dropped counts since the API started, with the provider each signal goes to.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DeliveryHealth({ health }: { health: typeof delivery.Type }) {
  const format = useFormat()
  const { provider, errors, counts, since } = health
  const signals = [
    ...provider === "local" ? [] : ["traces", "logs", "metrics"],
    "errors"
  ]

  return (
    <section className="rounded-lg border border-hairline text-xs">
      <header className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-hairline">
        <h2 className="font-medium text-[13px]">Monitoring delivery</h2>
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-fg-muted tabular-nums">
          <span>Redacted messages ({display("", counts.redacted_messages ?? 0, format)})</span>
          {!!counts.application_dropped && (
            <span className="text-warning-fg">
              Throttled app metrics ({display("", counts.application_dropped, format)})
            </span>
          )}
          <span>Since {display("at", since, format)}</span>
        </div>
      </header>
      <div
        className={"grid gap-4 p-4 " + (provider === "local"
          ? "items-center @min-[540px]:grid-cols-[1fr_2fr]"
          : "grid-cols-2 @min-[780px]:grid-cols-4")}
      >
        {provider === "local" && <p className="text-fg-muted">Logs, traces and metrics stay on this server.</p>}
        {signals.map((signal) => {
          const error = signal === "errors"
          const accepted = counts[error ? "errors_reported" : signal + "_exported"] ?? 0
          const lost = (counts[signal + "_dropped"] ?? 0) + (error ? counts.errors_rejected ?? 0 : 0)
          const total = accepted + lost

          return (
            <article key={signal}>
              <h3 className="flex flex-wrap justify-between gap-x-2 gap-y-1 font-medium">
                {signal === "metrics" ? "Metric points" : humanize(signal)}
                <span className="font-normal text-fg-muted">{humanize(error ? errors : provider)}</span>
              </h3>
              <div className="flex w-full my-2 h-1 overflow-hidden bg-selected rounded-full">
                {total > 0 && (
                  <>
                    <div className="bg-accent-solid" style={{ width: accepted / total * 100 + "%" }} />
                    {!!lost && <div className="bg-danger min-w-0.5 grow" />}
                  </>
                )}
              </div>
              <div className="flex flex-wrap justify-between gap-1 text-fg-muted tabular-nums">
                {total > 0 ?
                  (
                    <>
                      <span>{format.number(accepted)} accepted</span>
                      <span className={lost ? "text-danger-fg" : ""}>{format.number(lost)} lost</span>
                    </>
                  ) :
                  "No attempts"}
              </div>
            </article>
          )
        })}
      </div>
    </section>
  )
}
