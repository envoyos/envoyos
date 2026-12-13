/**
 * Present resource inventories, event streams and live measurements in place.
 * @stability unstable
 * @since 0.0.1
 */
import { AppLabel } from "@envoyos/ui/app-label"
import { ChevronRight } from "@envoyos/ui/icons"
import { Progress } from "@envoyos/ui/progress"
import { MachineIcon } from "../features/platform/components/MachineIdentity.tsx"
import { AppLink, SampleStatus } from "./RecordLinks.tsx"

import { ProviderMark } from "@envoyos/ui/provider-mark"
import { type Page, pages } from "../features/shell/model/pages.ts"
import { display, type Entry, keyOf, title } from "../lib/records.ts"
import { MetricTrend } from "./MetricTrend.tsx"
import { Status } from "./Status.tsx"

interface Props {
  caption: (row: Entry) => ReadonlyArray<unknown>
  page: Page
  layout: "catalog" | "timeline" | "metrics" | "volume" | "messages"
  rows: ReadonlyArray<Entry>
  href: (page: Page, id?: string) => string
}

/**
 * Open records without resizing their neighbors.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ResourceViews({ page, rows, href, layout, caption: describe }: Props) {
  const Icon = pages.find(([key]) => key === page)![2]
  const timeline = layout === "timeline"
  const cards = layout === "catalog" || layout === "metrics"
  const metric = page === "usage"
    ? (rows.some((item) => typeof item.tokens === "number") ? "tokens" : "requests")
    : "bytes"
  const total = rows.reduce((sum, row) => sum + (typeof row[metric] === "number" ? row[metric] : 0), 0)
  const colors = ["bg-accent-solid", "bg-teal-500", "bg-sky-500", "bg-amber-500", "bg-rose-500"]

  return (
    <section className="px-3 @min-[640px]:px-6 pb-16 pt-2">
      {layout === "volume" && total > 0 && (
        <div data-surface="card" className="mb-5 rounded-lg bg-panel p-5">
          <div className="text-xs text-fg-muted">
            {metric === "bytes" ? "Size of listed items" : "Listed " + metric}
          </div>
          <strong className="block mt-1 mb-4 text-2xl tracking-tight tabular-nums font-medium">
            {metric === "bytes" ? bytes(total) : total.toLocaleString()}
          </strong>
          <div className="flex h-3 overflow-hidden rounded-md">
            {rows.map((row, index) =>
              typeof row[metric] === "number" && (
                <div
                  key={index}
                  title={title(row) + " " + display(metric, row[metric])}
                  className={colors[index % colors.length]}
                  style={{ width: 100 * row[metric] / total + "%" }}
                />
              )
            )}
          </div>
        </div>
      )}
      <div
        className={cards
          ? "grid items-start gap-3 grid-cols-[repeat(auto-fill,minmax(min(100%,245px),1fr))]"
          : timeline
          ? "ml-2 border-l border-hairline pl-5"
          : "rounded-lg border border-hairline divide-y divide-hairline"}
      >
        {rows.map((row, index) => {
          const provider = String(row.provider ?? "")
          const time = row.nextAt ?? row.occurred ?? row.updated ?? row.started ?? row.expires ?? row.lastUse ??
            row.checked ?? row.detected ?? row.heartbeat ?? row.created ?? row.at
          const measurements = Object.entries(row.values ?? {})
          const caption = [
            ...new Set(
              describe(row).filter((value): value is string => typeof value === "string" && value !== title(row))
            )
          ]
          const headline = title(row)
          const name = page === "infrastructure"
            ? headline
            : (
              <a data-record="" className="after:absolute after:inset-0 after:rounded-lg" href={href(page, keyOf(row))}>
                {headline === row.app
                  ? <AppLabel app={headline} />
                  : cards
                  ? headline
                  : headline.replace(/([a-z])([A-Z])/g, "$1 $2")}
              </a>
            )
          return (
            <div
              key={keyOf(row) + index}
              className={"group/record relative block min-w-0 wrap-anywhere " + (cards
                ? "rounded-lg bg-panel hover:border-icon-muted/50"
                : timeline
                ? "relative mb-2 rounded-lg hover:bg-hover"
                : "hover:bg-hover")}
            >
              <div
                className={"rounded-lg " + (cards ? "p-4" : "px-3 py-3")}
              >
                <div className="flex items-center gap-2.5">
                  {timeline ?
                    (
                      <span className="absolute -left-[30px] grid size-[18px] place-items-center bg-bg text-icon">
                        <Icon size={14} />
                      </span>
                    )
                    : layout === "volume" ?
                    <i className={"size-2 shrink-0 rounded-sm " + colors[index % colors.length]} />
                    : layout !== "metrics" && (
                      <span
                        className={cards
                          ? "grid size-9 shrink-0 place-items-center rounded-lg border border-hairline bg-field text-icon"
                          : "text-icon"}
                      >
                        {page === "machines"
                          ? <MachineIcon row={row} size={19} />
                          : provider
                          ? <ProviderMark provider={provider} />
                          : <Icon size={cards ? 19 : 16} />}
                      </span>
                    )}
                  {cards && layout === "catalog"
                    ? <span className="flex-1" />
                    : (
                      <span className="min-w-0 flex-1 font-medium">
                        {name}
                      </span>
                    )}
                  {page === "infrastructure" ? <SampleStatus row={row} /> : (
                    <>
                      <Status row={row} />
                      <ChevronRight
                        size={13}
                        className="shrink-0 text-icon-muted opacity-50 group-hover/record:opacity-100"
                      />
                    </>
                  )}
                </div>
                {cards && layout === "catalog" && <h3 className="mt-4 text-sm font-[550] tracking-tight">{name}</h3>}
                {layout === "metrics" && (
                  <div className="mt-3 text-xl leading-tight font-medium tracking-tight tabular-nums">
                    {row.freshness === "unavailable"
                      ? "—"
                      : measurements.length
                      ? measurements.map(([key, value]) => (
                        <div key={key}>
                          {display(key, value)} <span className="text-xs text-fg-muted">{key}</span>
                        </div>
                      ))
                      : display("value", row.value ?? row.limit ?? row.count ?? row.source ?? row.scope)}
                  </div>
                )}
                {layout === "metrics" && <MetricTrend row={row} />}
                {layout === "volume" && typeof row[metric] === "number" && (
                  <div className="mt-2 flex gap-3 text-xs text-fg-muted tabular-nums">
                    <span>{metric === "bytes" ? bytes(row[metric]) : display(metric, row[metric]) + " " + metric}</span>
                    {typeof row.objects === "number" && <span>{row.objects.toLocaleString()} objects</span>}
                    {total > 0 && <span className="ml-auto">{(row[metric] / total * 100).toFixed(1)}%</span>}
                  </div>
                )}
                {typeof row.progress === "number" && (
                  <Progress
                    className="mt-2 w-full"
                    size="sm"
                    aria-label="Progress"
                    value={row.progress}
                    max={100}
                  />
                )}
                {typeof row.bytes === "number" && layout === "timeline" && (
                  <span className="text-xs tabular-nums text-fg-muted">{bytes(row.bytes)}</span>
                )}
                {typeof row.calls === "number" && (
                  <span className="text-xs tabular-nums text-fg-muted">{row.calls} tool calls</span>
                )}
                {Array.isArray(row.capabilities) && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {row.capabilities.map((item) => (
                      <span key={String(item)} className="rounded bg-field px-1.5 py-0.5 text-[11px] text-fg-muted">
                        {String(item)}
                      </span>
                    ))}
                  </div>
                )}
                {typeof row.concurrency === "number" && (
                  <div className="mt-2 flex items-center gap-1.5 text-xs text-fg-muted">
                    {Array.from({ length: Math.min(10, row.concurrency) }, (_, i) => (
                      <i className="w-2 h-3 rounded-xs bg-accent/60" key={i} />
                    ))}
                    {row.concurrency} concurrent{typeof row.app === "string" && (
                      <span className="ml-auto">
                        <AppLink app={row.app} />
                      </span>
                    )}
                  </div>
                )}
                <div className="flex flex-wrap justify-between gap-x-2 text-xs text-fg-muted empty:hidden [&>*]:mt-1.5">
                  {caption.map((value) =>
                    value === row.app
                      ? typeof row.concurrency === "number" ? null : <AppLink key={value} app={value} />
                      : <span key={value}>{value}</span>
                  )}
                  {typeof time === "number" && <time>{display("at", time)}</time>}
                  {typeof row.capacity === "number" && <span>{row.capacity} slots</span>}
                  {typeof row.preference === "string" && <span>{row.preference}</span>}
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}

function bytes(value: number) {
  const unit = value >= 1e9 ? 3 : value >= 1e6 ? 2 : value >= 1000 ? 1 : 0

  return (value / 1000 ** unit).toLocaleString(undefined, { maximumFractionDigits: 2 }) + " " +
    ["B", "KB", "MB", "GB"][unit]
}
