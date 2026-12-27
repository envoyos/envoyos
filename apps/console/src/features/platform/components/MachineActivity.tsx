/**
 * One worker machine: whether it takes jobs, and the jobs it ran last.
 * @stability unstable
 * @since 0.0.1
 */
import { Disclosure } from "@envoyos/ui/collapsible"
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

const jobs = (count: number) => count + (count === 1 ? " job" : " jobs")

/**
 * What a machine can take now, its latest jobs, and its technical details behind a disclosure.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function MachineActivity({ machine }: { machine: MachineInspection }) {
  const format = useFormat()
  const { href } = useScreen()

  const { capacity: approved, advertised: reported, capabilities, attempts } = machine
  const expired = machine.expires !== null && machine.expires <= Date.now()
  const ready = machine.online && !machine.draining && !machine.revoked && !expired &&
    capabilities.includes("image.checksum")
  const slots = ready ? Math.min(approved, reported) : 0

  return (
    <div className="@container grid min-w-0 gap-4">
      <dl className="grid gap-x-6 gap-y-4 rounded-xl border border-hairline p-4 @min-[540px]:grid-cols-3 [&_dt]:text-xs [&_dt]:text-fg-muted [&>div]:grid [&>div]:content-start [&>div]:gap-1">
        <div>
          <dt>Runs at once</dt>
          <dd className="font-medium text-ink tabular-nums">
            {slots ? jobs(slots) : "Takes no jobs now"}
            {slots > 0 && slots < approved && <span className="font-normal text-fg-muted"> of {approved}</span>}
          </dd>
        </div>
        <div>
          <dt>Works for</dt>
          <dd className="font-medium">
            <AppLink app={machine.app} />
          </dd>
        </div>
        <div>
          <dt>Last seen</dt>
          <dd className="font-medium text-ink tabular-nums">
            {machine.heartbeat ? format.when(machine.heartbeat, Date.now()) : "Not yet"}
          </dd>
        </div>
      </dl>
      <ApplicationPanel title="Recent jobs" icon={HistoryIcon}>
        <div className="divide-y divide-hairline">
          {!attempts.length && <p className="p-4 text-fg-muted">No jobs have run on this machine.</p>}
          {attempts.map((item) => (
            <a
              key={item.run + "/" + item.generation}
              href={href("runs", item.run)}
              className="focus-ring grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-3 transition-colors duration-150 hover:bg-hover @min-[540px]:grid-cols-[minmax(0,1fr)_110px_72px_150px_16px]"
            >
              <span title={item.job}>{humanize(item.job)}</span>
              <StatusValue name={item.active ? "Active" : item.outcome ?? "Expired"} />
              <span className="text-xs text-fg-muted tabular-nums @max-[539px]:order-last @max-[539px]:text-right">
                {item.finished !== null && format.duration(item.finished - item.started)}
              </span>
              <time className="text-xs text-fg-muted tabular-nums">{display("started", item.started, format)}</time>
              <ChevronRightIcon size={16} className="hidden text-icon-muted @min-[540px]:block" />
            </a>
          ))}
        </div>
      </ApplicationPanel>
      <Disclosure label="Details">
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-5 gap-y-2.5 px-1 text-xs wrap-anywhere [&_dt]:text-fg-muted">
          <dt>Machine ID</dt>
          <dd>
            <Identifier value={machine.id} />
          </dd>
          <dt>Limits</dt>
          <dd>You allow {jobs(approved)}, the machine offers {reported}</dd>
          <dt>Kinds of work</dt>
          <dd>{capabilities.join(", ") || "None"}</dd>
          {machine.expires !== null && (
            <>
              <dt>{expired ? "Access ended" : "Access ends"}</dt>
              <dd>{display("expires", machine.expires, format)}</dd>
            </>
          )}
        </dl>
      </Disclosure>
    </div>
  )
}
