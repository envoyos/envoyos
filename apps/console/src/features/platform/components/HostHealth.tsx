/**
 * Owner diagnostics and resource requests based on the last known host state.
 * @stability unstable
 * @since 0.0.1
 */
import type { Agent, Managed, Request } from "@envoyos/protocol/Agent"
import { diagnosis, presets, ResourceLimits } from "@envoyos/protocol/DiagnosticsHost"
import { Button } from "@envoyos/ui/button"
import { Input } from "@envoyos/ui/input"
import { Schema } from "effect"
import { useState } from "react"

import { restoring } from "../model/installation.ts"

type Actions = { send: (request: typeof Request.Type) => void; disabled: boolean }
type Limits = typeof ResourceLimits.Type

function size(mib: number) {
  return mib >= 1024 ? (mib / 1024).toFixed(1) + " GiB" : Math.ceil(mib) + " MiB"
}

const fields = [
  { key: "cpu", label: "CPU cores", min: 0.25, max: 32, step: 0.25 },
  { key: "memoryMiB", label: "Memory (MiB)", min: 128, max: 65536, step: 1 },
  { key: "connections", label: "PostgreSQL connections", min: 1, max: 64, step: 1 }
] as const

function draft(limits: Limits) {
  return { cpu: String(limits.cpu), memoryMiB: String(limits.memoryMiB), connections: String(limits.connections) }
}

function Resources(
  { app, expected, send, disabled, minimum, allowance }: Actions & {
    allowance: number
    minimum: number
    app: typeof Managed.Type
    expected: Limits
  }
) {
  const [values, setValues] = useState(() => draft(expected))
  const next = { cpu: Number(values.cpu), memoryMiB: Number(values.memoryMiB), connections: Number(values.connections) }
  const shortfall = next.connections - allowance
  const allowed = next.connections >= minimum && Schema.is(ResourceLimits)(next) &&
    fields.some(({ key }) => expected[key] !== next[key])
  return (
    <details className="rounded-lg border p-3">
      <summary className="cursor-pointer">
        {app.slug} · {expected.cpu} CPU · {size(expected.memoryMiB)} · {expected.connections} connections
      </summary>
      <form
        className="mt-3 grid gap-3"
        onSubmit={(event) => {
          event.preventDefault()
          if (allowed && !disabled) {
            send({ action: "resources", id: app.id, slug: app.slug, revision: app.revision, expected, ...next })
          }
        }}
      >
        <div className="flex flex-wrap gap-2">
          {Object.entries(presets).map(([name, preset]) => (
            <Button key={name} type="button" variant="outline" onClick={() => setValues(draft(preset))}>{name}</Button>
          ))}
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          {fields.map(({ key, label, ...bounds }) => (
            <label key={key} className="grid gap-1">
              {label}
              <Input
                type="number"
                {...bounds}
                min={key === "connections" ? minimum : bounds.min}
                required
                value={values[key]}
                onChange={(event) => setValues({ ...values, [key]: event.target.value })}
              />
            </label>
          ))}
        </div>
        {next.connections < minimum && (
          <p role="alert">Plan rejected. This release needs at least {minimum} connections.</p>
        )}
        {next.connections > expected.connections && shortfall > 0 && Number.isInteger(shortfall) && (
          <p role="alert">
            This plan exceeds the last reported budget by {shortfall}{" "}
            {shortfall === 1 ? "connection" : "connections"}. Lower another app’s limit or request fewer connections.
          </p>
        )}
        <p>
          Changing limits restarts a running app and can interrupt requests. A stopped app stays stopped. Lowering the
          connection limit affects new connections.
        </p>
        <div>
          <Button type="submit" disabled={!allowed || disabled}>
            {app.running ? "Apply and restart" : "Apply limits"}
          </Button>
        </div>
      </form>
    </details>
  )
}

/** @internal */
export function HostHealth({ host, send, disabled }: Actions & { host: typeof Agent.Type }) {
  const snapshot = host.diagnostics
  if (!snapshot) return <p className="text-sm">Host diagnostics unavailable. Check the host service and PostgreSQL.</p>
  const { capacity, connections, containers, databases, incidents, apps } = snapshot
  return (
    <section className="grid min-w-0 gap-3 text-sm" aria-label="Host health">
      <h3 className="font-medium">Host health</h3>
      <p>
        Sampled {new Date(snapshot.sampledAt).toLocaleString()} · {capacity.cores} cores · one-minute load{" "}
        {capacity.load} · {size(capacity.availableMiB)} of {size(capacity.memoryMiB)} RAM available ·{" "}
        {size(capacity.freeDiskMiB)} of {size(capacity.diskMiB)} database storage free
      </p>
      {Date.now() - snapshot.sampledAt > (host.providers?.runtime?.refreshSeconds ?? 60) * 3000 && (
        <p role="status">Host diagnostics stale. Check the host service before changing limits.</p>
      )}
      <div>
        <h4 className="font-medium">PostgreSQL connections</h4>
        <p>
          {connections.sessions} of {connections.maximum} open · {connections.active} active · {connections.idle} idle ·
          {" "}
          {connections.blocked} waiting on locks · {connections.migrating} migration sessions
        </p>
        <p>
          {Math.max(0, connections.maximum - connections.reserved - connections.sessions)} ordinary slots free now ·
          {" "}
          {connections.reserved} reserved for administration
        </p>
        <p>
          Budget · {connections.platform} platform · {connections.applications} app limits · {connections.migrations}
          {" "}
          for migrations · {connections.available < 0
            ? `${-connections.available} over budget`
            : `${connections.available} available for apps`}
        </p>
      </div>
      {apps.map(({ id, sample, profile, logs }) => {
        const app = host.managed.find((row) => row.id === id)

        if (!app) return null

        const reason = diagnosis(sample, snapshot.sampledAt)
        const db = databases.find((row) => row.workload === "app" && row.name === app.slug)
        const errors = logs?.filter((entry) => entry.level === "Error").length

        return (
          <article key={id}>
            <h4 className="font-medium">
              {app.slug} · {app.paused ? "Paused" : app.running ? "Process running" : "Process stopped"}
            </h4>
            <p>
              {app.cpu && <>{app.cpu} CPU · {app.memory} RAM · </>}
              {db
                ? (
                  <>
                    {size(db.bytes / 1048576)} database · {db.runtimeSessions}
                    {db.limit !== null && "/" + db.limit} runtime connections
                  </>
                )
                : "Database metrics unavailable"}
            </p>
            {app.running && (
              <>
                <p>{reason ?? (app.healthy ? "Ready for requests" : "Public route failed. Check DNS and TLS.")}</p>
                {sample && (
                  <>
                    <p>
                      Pool {sample.used}/{sample.max} busy
                      {sample.poolPending !== undefined && <> · {sample.poolPending} waiting for a connection</>}
                      {sample.poolCheckoutMs !== undefined && (
                        <>
                          {" "}
                          · Probe checkout{" "}
                          {sample.poolCheckoutMs === null ? "unavailable" : `${sample.poolCheckoutMs} ms`}
                        </>
                      )}
                    </p>
                    {sample.poolPending !== undefined && sample.poolPending > 0 && (
                      <p>
                        Reduce concurrent imports or shorten transactions.
                        {connections.available > 0
                          ? " If waits persist, consider raising the app limit."
                          : " Free up budget before raising the app limit."}
                      </p>
                    )}
                    <p>
                      Database {sample.database} · Issuer {sample.issuer}
                      {sample.transport && <> · {sample.transport} route</>}
                      {sample.issuerMs !== undefined && <> · {sample.issuerMs} ms</>} · Worker {sample.worker}
                    </p>
                    <p>
                      Sample age at host check{" "}
                      {Math.max(0, Math.round((snapshot.sampledAt - sample.sampledAt) / 1000))}s · Last ready{" "}
                      {sample.lastSuccess ? new Date(sample.lastSuccess).toLocaleString() : "never"}
                    </p>
                    {sample.ai && <p>Last observed AI {sample.ai} · Storage {sample.storage}</p>}
                    {(sample.ai === "unavailable" || sample.storage === "unavailable") && (
                      <p>Check provider configuration and app grants.</p>
                    )}
                  </>
                )}
              </>
            )}
            {app.status !== "removed" && (logs
              ? (
                <details>
                  <summary className="cursor-pointer">
                    Redacted logs · {errors} {errors === 1 ? "error" : "errors"} in {logs.length} recent{" "}
                    {logs.length === 1 ? "line" : "lines"}
                  </summary>
                  <p>
                    Last hour, up to 20 lines. The host estimates severity and topic. Message text stays on the host.
                  </p>
                  <ul className="max-h-48 overflow-auto">
                    {logs.map((entry, index) => (
                      <li key={entry.at + ":" + index}>
                        {new Date(entry.at).toLocaleString()} · {entry.level} · {entry.topic}
                      </li>
                    ))}
                  </ul>
                </details>
              )
              : <p>Container logs unavailable.</p>)}
            {profile && (
              <p>
                Minimum {profile.minimum} · Recommended {profile.recommended} · Reserved for listeners{" "}
                {profile.listeners} and workflows {profile.workflows}
              </p>
            )}
          </article>
        )
      })}
      {incidents.length === 0 ?
        <p>No open or recent incidents.</p> :
        (
          <details open={incidents.some((item) => item.resolved === null)}>
            <summary className="cursor-pointer">
              {incidents.filter((item) => item.resolved === null).length} open incidents · Recent history
            </summary>
            <ul className="grid gap-2 py-2">
              {incidents.map((item) => (
                <li key={item.key + item.started}>
                  <strong>{item.resolved === null ? "Open" : "Resolved"}</strong> · {item.summary} {item.count}{" "}
                  observations from {new Date(item.started).toLocaleString()} to{" "}
                  {new Date(item.resolved ?? item.latest).toLocaleString()}
                  {!item.notified ? " · Inbox delivery pending" : ""}
                </li>
              ))}
            </ul>
          </details>
        )}
      <details>
        <summary className="cursor-pointer">CPU and memory by service</summary>
        <p className="mt-2">100% CPU is one full core.</p>
        <ul>
          {containers.map(({ service, status, cpu, memory }) => (
            <li key={service}>{service} · {status} · {cpu} CPU · {memory}</li>
          ))}
          {host.managed.map((app) => (
            <li key={app.id}>
              {app.slug} · {app.running ? (app.cpu + " CPU · " + app.memory) : "Stopped"} ·{" "}
              {apps.find((row) => row.id === app.id)?.attempts ?? 0} automatic restarts
            </li>
          ))}
        </ul>
      </details>
      <details>
        <summary className="cursor-pointer">PostgreSQL databases</summary>
        <ul className="grid gap-2 py-2">
          {databases.map((row) => (
            <li key={row.workload + row.name}>
              <strong>{row.workload === "app" && "App · "}{row.name}</strong> · {size(row.bytes / 1048576)} total ·{" "}
              {size(row.indexes / 1048576)} indexes · {row.deadRows} estimated dead rows
              <p>
                {row.sessions} open · {row.active} active · {row.idle} idle · {row.runtimeSessions}
                {row.limit !== null && `/${row.limit}`} runtime ({row.runtimeActive} active) · {row.migrating}{" "}
                migration sessions
              </p>
              <p>
                {row.longQueries} over 30s · {row.idleTransactions} idle in transaction · {row.blocked}{" "}
                waiting on locks · {row.deadlocks} deadlocks since statistics reset
              </p>
            </li>
          ))}
        </ul>
      </details>
      {apps.map(({ id, limits, profile }) => {
        const app = host.managed.find((item) => item.id === id)
        const db = databases.find((row) => row.workload === "app" && row.name === app?.slug)
        const allocated = Math.max(db?.limit ?? limits.connections, db?.runtimeSessions ?? 0)
        return app?.status === "active"
          ? (
            <Resources
              minimum={profile?.minimum ?? 1}
              allowance={allocated + connections.available}
              key={id + JSON.stringify(limits)}
              app={app}
              expected={limits}
              send={send}
              disabled={disabled || restoring(host, id)}
            />
          )
          : null
      })}
    </section>
  )
}
