/**
 * Worker limits and execution history.
 * @stability unstable
 * @since 0.0.1
 */
import { useQuery } from "@envoyos/react/Requests"

import { Button } from "@envoyos/ui/button"
import { ChevronRightIcon, HistoryIcon } from "@envoyos/ui/icons"
import { Identifier } from "@envoyos/ui/identifier"
import { Skeleton } from "@envoyos/ui/skeleton"
import { ApplicationPanel } from "../../../components/ApplicationPanel.tsx"
import { AppLink } from "../../../components/RecordLinks.tsx"
import { Status } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { attemptDuration } from "../../../lib/elapsed.ts"
import { display, humanize, keyOf } from "../../../lib/records.ts"

/**
 * Compare the approved ceiling with the worker's reported capacity.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function MachineScreen() {
  const { selected: worker, operator, view, href } = useScreen()
  const { result, refresh } = useQuery(operator.detail(view))

  if (!worker) return null

  const approved = Number(worker.capacity)
  const reported = Number(worker.advertised)
  const capabilities = Array.isArray(worker.capabilities) ? worker.capabilities : []
  const expired = typeof worker.expires === "number" && worker.expires <= Date.now()
  const slots =
    worker.online && !worker.draining && !worker.revoked && !expired && capabilities.includes("image.checksum")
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
          {typeof worker.app === "string" && (
            <div className="flex flex-wrap items-center justify-between gap-2 @min-[540px]:grid">
              <dt className="text-xs text-fg-muted">Application</dt>
              <dd>
                <AppLink app={worker.app} />
              </dd>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 @min-[540px]:grid">
            <dt className="text-xs text-fg-muted">Last heartbeat</dt>
            <dd className="tabular-nums">
              {worker.heartbeat ? display("heartbeat", worker.heartbeat) : "No heartbeat yet"}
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
              <Identifier value={keyOf(worker)} />
            </dd>
            <dt>Reported capacity</dt>
            <dd>{reported} {reported === 1 ? "slot" : "slots"}</dd>
            <dt>Capabilities</dt>
            <dd>{capabilities.join(", ") || "None"}</dd>
            {typeof worker.expires === "number" && (
              <>
                <dt>{expired ? "Expired" : "Expires"}</dt>
                <dd>{display("expires", worker.expires)}</dd>
              </>
            )}
          </dl>
        </details>
      </section>
      <ApplicationPanel title="Recent attempts" icon={HistoryIcon}>
        <div className="divide-y divide-hairline">
          {result._tag === "Failure" && (
            <div className="flex flex-wrap items-center justify-between gap-3 p-4" role="alert">
              Couldn’t load recent attempts.
              <Button size="sm" variant="secondary" onClick={refresh}>Retry</Button>
            </div>
          )}
          {result._tag === "Success" && !result.value.length && (
            <p className="p-4 text-fg-muted">No jobs have run on this machine.</p>
          )}
          {result._tag === "Initial" && (
            <Skeleton loading label="Loading recent attempts">
              <div className={attemptRow}>
                <span>Verify checksums</span>
                <span className={started}>Today at 10:00 AM</span>
                <span className={duration}>1.2 s</span>
                <Status row={{ status: "Completed" }} />
              </div>
            </Skeleton>
          )}
          {result._tag === "Success" && result.value.map((item) => (
            <a
              key={String(item.run) + "/" + item.generation}
              href={href("runs", String(item.run))}
              className={attemptRow + " focus-ring transition-colors duration-150 hover:bg-hover"}
            >
              <span title={String(item.job)}>{humanize(String(item.job))}</span>
              <time className={started}>{display("started", item.started)}</time>
              <span className={duration}>
                {typeof item.finished === "number" && attemptDuration(item.finished - Number(item.started))}
              </span>
              <Status row={{ status: item.active ? "Active" : item.outcome ?? "Expired" }} />
              <ChevronRightIcon size={14} className="hidden text-icon-muted @min-[540px]:block" />
            </a>
          ))}
        </div>
      </ApplicationPanel>
    </div>
  )
}
