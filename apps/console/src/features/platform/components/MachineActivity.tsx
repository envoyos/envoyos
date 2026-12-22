/**
 * Worker limits and execution history.
 * @stability unstable
 * @since 0.0.1
 */
import { useFormat } from "@envoyos/ui/format-provider"
import { ChevronRightIcon, HistoryIcon } from "@envoyos/ui/icons"
import { Identifier } from "@envoyos/ui/identifier"

import { ApplicationPanel } from "../../../components/ApplicationPanel.tsx"
import { AppLink } from "../../../components/RecordLinks.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display } from "../../../lib/displayValue.ts"
import { humanize } from "../../../lib/humanize.ts"
import type { MachineInspection } from "../model/machine.ts"

/**
 * A machine's job slots, details and latest attempts.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function MachineActivity({ machine }: { machine: MachineInspection }) {
  const format = useFormat()
  const { href } = useScreen()

  const { capacity: approved, advertised: reported, capabilities, attempts } = machine
  const expired = machine.expires !== null && machine.expires <= Date.now()
  const slots = machine.online && !machine.draining && !machine.revoked && !expired &&
      capabilities.includes("image.checksum")
    ? Math.min(approved, reported)
    : 0

  const attemptRow =
    "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-3 @min-[540px]:grid-cols-[minmax(0,1fr)_150px_72px_110px_14px]"
  const started =
    "col-start-1 row-start-2 text-xs tabular-nums text-fg-muted @min-[540px]:col-auto @min-[540px]:row-auto"
  const duration =
    "col-start-2 row-start-2 text-right text-xs tabular-nums text-fg-muted @min-[540px]:col-auto @min-[540px]:row-auto @min-[540px]:text-left"

  return (
    <div className="@container grid min-w-0 gap-4">
      <section className="overflow-hidden rounded-xl border border-hairline">
        <dl className="grid items-center gap-4 bg-panel/40 p-4 @min-[540px]:grid-cols-3">
          <div className="grid gap-2">
            <dt className="text-xs text-fg-muted">Available</dt>
            <dd className="flex flex-wrap items-center gap-3">
              <span className="font-medium tabular-nums">{slots} of {approved} job slots</span>
              <span className="flex w-20 gap-1" aria-hidden="true">
                {Array.from({ length: approved }, (_, i) => (
                  <span key={i} className={"h-2 flex-1 rounded-sm " + (i < slots ? "bg-accent-solid" : "bg-field-2")} />
                ))}
              </span>
            </dd>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 @min-[540px]:grid">
            <dt className="text-xs text-fg-muted">Application</dt>
            <dd>
              <AppLink app={machine.app} />
            </dd>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 @min-[540px]:grid">
            <dt className="text-xs text-fg-muted">Last heartbeat</dt>
            <dd className="tabular-nums">
              {machine.heartbeat ? display("heartbeat", machine.heartbeat, format) : "No heartbeat yet"}
            </dd>
          </div>
        </dl>
        <details className="group border-t border-hairline text-xs">
          <summary className="focus-ring flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-fg-muted hover:text-fg">
            <ChevronRightIcon size={14} className="group-open:rotate-90" />Machine details
          </summary>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-5 gap-y-3 px-4 pb-4 [&_dt]:text-fg-muted">
            <dt>Machine ID</dt>
            <dd>
              <Identifier value={machine.id} />
            </dd>
            <dt>Reported capacity</dt>
            <dd>{reported} {reported === 1 ? "slot" : "slots"}</dd>
            <dt>Capabilities</dt>
            <dd>{capabilities.join(", ") || "None"}</dd>
            {machine.expires !== null && (
              <>
                <dt>{expired ? "Expired" : "Expires"}</dt>
                <dd>{display("expires", machine.expires, format)}</dd>
              </>
            )}
          </dl>
        </details>
      </section>
      <ApplicationPanel title="Recent attempts" icon={HistoryIcon}>
        <div className="divide-y divide-hairline">
          {!attempts.length && <p className="p-4 text-fg-muted">No jobs have run on this machine.</p>}
          {attempts.map((item) => (
            <a
              key={item.run + "/" + item.generation}
              href={href("runs", item.run)}
              className={attemptRow + " focus-ring transition-colors duration-150 hover:bg-hover"}
            >
              <span title={item.job}>{humanize(item.job)}</span>
              <time className={started}>{display("started", item.started, format)}</time>
              <span className={duration}>
                {item.finished !== null && format.duration(item.finished - item.started)}
              </span>
              <StatusValue name={item.active ? "Active" : item.outcome ?? "Expired"} />
              <ChevronRightIcon size={14} className="hidden text-icon-muted @min-[540px]:block" />
            </a>
          ))}
        </div>
      </ApplicationPanel>
    </div>
  )
}
