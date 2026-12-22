/**
 * Owner diagnostics and resource requests based on the last known host state.
 * @stability unstable
 * @since 0.0.1
 */
import type { Agent, Managed, Request } from "@envoyos/protocol/Agent"
import { diagnosis, presets, type ResourceLimits } from "@envoyos/protocol/DiagnosticsHost"
import { Button } from "@envoyos/ui/button"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { useFormat } from "@envoyos/ui/format-provider"
import { Input } from "@envoyos/ui/input"
import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"

import { StatusValue } from "../../../components/Status.tsx"
import { fieldError } from "../../../lib/fieldError.ts"
import { humanize } from "../../../lib/humanize.ts"
import { severityKind } from "../../observability/model/severity.ts"
import { connectionLimitsForm, connectionLimitsValues } from "../model/connectionLimitsForm.ts"
import { restoring, runtimeState } from "../model/installation.ts"
import { Readings } from "./Readings.tsx"

type Actions = { send: (request: typeof Request.Type) => void; disabled: boolean }
type Limits = typeof ResourceLimits.Type

const mebibyte = 1024 ** 2

const fields = [
  { key: "cpu", label: "CPU cores", step: 0.25 },
  { key: "memoryMiB", label: "Memory (MB)", step: 1 },
  { key: "connections", label: "PostgreSQL connections", step: 1 }
] as const

function Resources(
  { app, expected, send, disabled, minimum, allowance }: Actions & {
    allowance: number
    minimum: number
    app: typeof Managed.Type
    expected: Limits
  }
) {
  const format = useFormat()

  const schema = connectionLimitsForm({ minimum, allowance, current: expected })

  const form = useForm({
    defaultValues: connectionLimitsValues(expected),
    validators: { onChange: Schema.toStandardSchemaV1(schema) },
    onSubmit: ({ value }) => {
      if (disabled) return

      send({
        action: "resources",
        id: app.id,
        slug: app.slug,
        revision: app.revision,
        expected,
        ...Schema.decodeSync(schema)(value)
      })
    }
  })

  return (
    <details className="rounded-lg border border-hairline p-3">
      <summary className="cursor-pointer">
        <span className="font-medium">Limits for {humanize(app.slug)}</span>
        <span className="ml-2 text-xs text-fg-muted">
          {format.number(expected.cpu)} CPU, {format.bytes(expected.memoryMiB * mebibyte)} RAM and{" "}
          {format.number(expected.connections)} connections
        </span>
      </summary>
      <form
        noValidate
        className="mt-3 grid gap-3"
        onSubmit={(event) => {
          event.preventDefault()
          void form.handleSubmit()
        }}
      >
        <div className="flex flex-wrap gap-2">
          {Object.entries(presets).map(([name, preset]) => (
            <Button
              key={name}
              type="button"
              variant="outline"
              onClick={() => {
                const values = connectionLimitsValues(preset)
                for (const { key } of fields) form.setFieldValue(key, values[key])
              }}
            >
              {humanize(name)}
            </Button>
          ))}
        </div>
        <div className="grid gap-2 @min-[580px]:grid-cols-3">
          {fields.map(({ key, label, step }) => (
            <form.Field key={key} name={key}>
              {(field) => {
                const error = fieldError(field.state.meta)

                return (
                  <Field invalid={!!error}>
                    <FieldLabel>{label}</FieldLabel>
                    <Input
                      type="number"
                      step={step}
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(event) => field.handleChange(event.currentTarget.value)}
                    />
                    {error && <FieldError role="alert">{error}</FieldError>}
                  </Field>
                )
              }}
            </form.Field>
          ))}
        </div>
        <p>
          Changing limits restarts a running app and can interrupt requests. A stopped app stays stopped. Lowering the
          connection limit affects new connections.
        </p>
        <form.Subscribe selector={(state) => fields.some(({ key }) => Number(state.values[key]) !== expected[key])}>
          {(changed) => (
            <div>
              <Button type="submit" disabled={!changed || disabled}>
                {app.running ? "Apply and restart" : "Apply limits"}
              </Button>
            </div>
          )}
        </form.Subscribe>
      </form>
    </details>
  )
}

/**
 * Host capacity, PostgreSQL connections, incidents and per-app resource limits.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function HostHealth({ host, send, disabled }: Actions & { host: typeof Agent.Type }) {
  const format = useFormat()

  const snapshot = host.diagnostics
  if (!snapshot) return <p className="text-sm">Host diagnostics unavailable. Check the host service and PostgreSQL.</p>

  const { capacity, connections, containers, databases, incidents, apps } = snapshot
  const now = Date.now()
  const size = (mib: number) => format.bytes(mib * mebibyte)

  return (
    <section className="grid min-w-0 gap-3 text-sm" aria-label="Host health">
      <div>
        <header className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-medium">Host health</h3>
          <span className="text-xs text-fg-muted">Checked {format.when(snapshot.sampledAt, now)}</span>
        </header>
        <Readings
          items={[
            ["CPU cores", capacity.cores],
            ["Load over 1 minute", capacity.load],
            ["Available memory", size(capacity.availableMiB) + " of " + size(capacity.memoryMiB)],
            ["Free database space", size(capacity.freeDiskMiB) + " of " + size(capacity.diskMiB)]
          ]}
        />
        {now - snapshot.sampledAt > (host.providers?.runtime?.refreshSeconds ?? 60) * 3000 && (
          <p role="status" className="text-warning-fg">
            These readings are out of date. Check the host before changing limits.
          </p>
        )}
      </div>
      <div className="border-t border-hairline pt-3">
        <h4 className="font-medium">PostgreSQL connections</h4>
        <Readings
          items={[
            ["Open", connections.sessions + " of " + connections.maximum],
            ["Active", connections.active],
            ["Idle", connections.idle],
            ["Waiting on locks", connections.blocked],
            ["Migrating", connections.migrating],
            ["Free", Math.max(0, connections.maximum - connections.reserved - connections.sessions)],
            ["Reserved for admins", connections.reserved]
          ]}
        />
        <h4 className="mt-2 font-medium">Connection limits</h4>
        <Readings
          items={[
            ["Platform", connections.platform],
            ["Apps", connections.applications],
            ["Migrations", connections.migrations],
            [
              "Available for apps",
              connections.available < 0
                ? <span className="text-warning-fg">{-connections.available} over limit</span>
                : connections.available
            ]
          ]}
        />
      </div>
      {apps.map(({ id, sample, profile, logs }) => {
        const app = host.managed.find((row) => row.id === id)

        if (!app) return null

        const reason = diagnosis(sample, snapshot.sampledAt)
        const database = databases.find((row) => row.workload === "app" && row.name === app.slug)
        const errors = logs?.filter((entry) => entry.level === "Error").length

        return (
          <article key={id} className="grid gap-1 border-t border-hairline pt-3">
            <header className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-medium">{humanize(app.slug)}</h4>
              <StatusValue name={runtimeState(app)} />
            </header>
            {app.sleeping && <p className="text-fg-muted">Starts when a job is due.</p>}
            <Readings
              items={[
                ["CPU", app.cpu || undefined],
                ["Memory", app.cpu ? app.memory : undefined],
                ["Database size", database ? format.bytes(database.bytes) : app.static ? undefined : "Unavailable"],
                [
                  "App connections",
                  database &&
                  (database.limit === null
                    ? database.runtimeSessions
                    : database.runtimeSessions + " of " + database.limit)
                ]
              ]}
            />
            {app.running && (
              <>
                <p>
                  {reason ?? (app.healthy ? "Ready for requests" : "Public address unavailable. Check DNS and TLS.")}
                </p>
                {sample && (
                  <>
                    <Readings
                      items={[
                        ["Connections in use", sample.used + " of " + sample.max],
                        ["Waiting for a connection", sample.poolPending],
                        [
                          "Time to connect",
                          sample.poolCheckoutMs === null ?
                            "Unavailable"
                            : sample.poolCheckoutMs !== undefined
                            ? format.duration(sample.poolCheckoutMs)
                            : undefined
                        ]
                      ]}
                    />
                    {sample.poolPending !== undefined && sample.poolPending > 0 && (
                      <p>
                        Reduce concurrent imports or shorten transactions.
                        {connections.available > 0
                          ? " If waits persist, consider raising the app limit."
                          : " Lower another app’s connection limit first."}
                      </p>
                    )}
                    <Readings
                      items={[
                        ["Database", <StatusValue name={sample.database} />],
                        ["Identity provider", <StatusValue name={sample.issuer} />],
                        ["Route", sample.transport ? <StatusValue name={sample.transport} /> : undefined],
                        [
                          "Identity response time",
                          sample.issuerMs != null ? format.duration(sample.issuerMs) : undefined
                        ],
                        ["Worker", <StatusValue name={sample.worker} />],
                        [
                          "Sample age at check",
                          format.duration(Math.max(0, snapshot.sampledAt - sample.sampledAt), { units: 1 })
                        ],
                        ["Last ready", sample.lastSuccess ? format.when(sample.lastSuccess, now) : "Never"],
                        ["AI", sample.ai ? <StatusValue name={sample.ai} /> : undefined],
                        ["Storage", sample.storage ? <StatusValue name={sample.storage} /> : undefined]
                      ]}
                    />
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
                    Redacted logs ({errors} {errors === 1 ? "error" : "errors"} in {logs.length}{" "}
                    {logs.length === 1 ? "line" : "lines"})
                  </summary>
                  <p>
                    Up to 20 entries from the past hour. The host estimates severity and topic. Message text stays on
                    the host.
                  </p>
                  <ul className="max-h-48 overflow-auto">
                    {logs.map((entry, index) => (
                      <li key={entry.at + ":" + index} className="flex flex-wrap items-center gap-3 py-1.5 text-xs">
                        <time className="tabular-nums text-fg-muted">{format.when(entry.at, now)}</time>
                        <StatusValue name={entry.level} kind={severityKind(entry.level)} />
                        <span>{humanize(entry.topic)}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              )
              : <p>Container logs unavailable.</p>)}
            {profile && (
              <Readings
                items={[
                  ["Minimum connections", profile.minimum],
                  ["Recommended", profile.recommended],
                  ["Reserved for listeners", profile.listeners],
                  ["Reserved for workflows", profile.workflows]
                ]}
              />
            )}
          </article>
        )
      })}
      {incidents.length === 0 ?
        <p>No open or recent incidents.</p> :
        (
          <details open={incidents.some((item) => item.resolved === null)}>
            <summary className="cursor-pointer">
              Recent incidents ({incidents.filter((item) => item.resolved === null).length} open)
            </summary>
            <ul className="grid gap-2 py-2">
              {incidents.map((item) => (
                <li key={item.key + item.started}>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusValue name={item.resolved === null ? "Open" : "Resolved"} />
                    <span>{item.summary}</span>
                  </div>
                  {format.number(item.count)} observations, {format.range(item.started, item.resolved ?? item.latest)}
                  {!item.notified && <p>Inbox delivery pending</p>}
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
            <li className="flex flex-wrap items-center gap-3 py-2 text-xs" key={service}>
              <span className="mr-auto font-medium">{humanize(service)}</span>
              <StatusValue name={status} />
              <span>{cpu} CPU</span>
              <span>{memory}</span>
            </li>
          ))}
          {host.managed.map((app) => (
            <li className="flex flex-wrap items-center gap-3 py-2 text-xs" key={app.id}>
              <span className="mr-auto font-medium">{humanize(app.slug)}</span>
              {app.running
                ? (
                  <>
                    <span>{app.cpu} CPU</span>
                    <span>{app.memory}</span>
                  </>
                )
                : <StatusValue name="Stopped" />}
              <span>{apps.find((row) => row.id === app.id)?.attempts ?? 0} automatic restarts</span>
            </li>
          ))}
        </ul>
      </details>
      <details>
        <summary className="cursor-pointer">PostgreSQL databases</summary>
        <ul className="grid gap-2 py-2">
          {databases.map((row) => (
            <li key={row.workload + row.name}>
              <h4 className="font-medium">{row.name} {row.workload === "app" && "(app)"}</h4>
              <Readings
                items={[
                  ["Database size", format.bytes(row.bytes)],
                  ["Indexes", format.bytes(row.indexes)],
                  ["Estimated dead rows", row.deadRows],
                  ["Open connections", row.sessions],
                  ["Active connections", row.active],
                  ["Idle connections", row.idle],
                  [
                    "Runtime connections",
                    row.limit === null ? row.runtimeSessions : row.runtimeSessions + " of " + row.limit
                  ],
                  ["Active runtime connections", row.runtimeActive],
                  ["Migration sessions", row.migrating],
                  ["Queries over 30 seconds", row.longQueries],
                  ["Idle transactions", row.idleTransactions],
                  ["Waiting on locks", row.blocked],
                  ["Deadlocks since reset", row.deadlocks]
                ]}
              />
            </li>
          ))}
        </ul>
      </details>
      {apps.map(({ id, limits, profile }) => {
        const app = host.managed.find((item) => item.id === id)
        const database = databases.find((row) => row.workload === "app" && row.name === app?.slug)
        const allocated = Math.max(database?.limit ?? limits.connections, database?.runtimeSessions ?? 0)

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
