/**
 * Review signed candidates and select when the host may install them.
 * @stability unstable
 * @since 0.0.1
 */
import type { Agent, Request } from "@envoyos/protocol/Agent"
import { updateAttempts, type UpdatePolicy } from "@envoyos/protocol/Updates"
import { Button } from "@envoyos/ui/button"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { useFormat } from "@envoyos/ui/format-provider"
import { Input } from "@envoyos/ui/input"
import { NativeSelect } from "@envoyos/ui/native-select"
import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"

import { TimeZoneSelect } from "../../../components/TimeZoneSelect.tsx"
import { fieldError } from "../../../lib/fieldError.ts"
import { humanize } from "../../../lib/humanize.ts"
import { AppUpdatesForm, type AppUpdatesValues, appUpdatesValues } from "../model/appUpdateOverrideForm.ts"
import { restoring } from "../model/installation.ts"

type Props = { host: typeof Agent.Type; send: (request: typeof Request.Type) => void; disabled: boolean }

type Policy = typeof UpdatePolicy.Type

function Mode({ value, change, inherit }: { value: string; change: (value: string) => void; inherit: boolean }) {
  return (
    <NativeSelect value={value} onChange={(event) => change(event.currentTarget.value)}>
      {inherit && <option value="">Use default</option>}
      <option value="manual">Ask first</option>
      <option value="pinned">Keep current version</option>
      <option value="patch">Automatic patches</option>
      <option value="stable">Automatic stable releases</option>
      <option value="beta">Include beta releases automatically</option>
    </NativeSelect>
  )
}

function PolicyForm({ policy, slugs, send, disabled }: {
  policy: Policy
  slugs: ReadonlyArray<string>
  send: Props["send"]
  disabled: boolean
}) {
  const format = useFormat()
  const defaultValues: typeof AppUpdatesValues.Encoded = appUpdatesValues(policy, slugs)
  const form = useForm({
    defaultValues,
    validators: { onChange: Schema.toStandardSchemaV1(AppUpdatesForm) },
    onSubmit: ({ value }) => send({ action: "policy", policy: Schema.decodeSync(AppUpdatesForm)(value) })
  })

  return (
    <form
      noValidate
      className="grid gap-3 pt-3"
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <div className="flex flex-wrap items-end gap-3">
        <form.Field name="mode">
          {(field) => (
            <Field>
              <FieldLabel>Default</FieldLabel>
              <Mode value={field.state.value} change={field.handleChange} inherit={false} />
            </Field>
          )}
        </form.Field>
        <form.Field name="zone">
          {(field) => {
            const error = fieldError(field.state.meta)

            return (
              <Field invalid={!!error}>
                <FieldLabel>Time zone</FieldLabel>
                <TimeZoneSelect value={field.state.value} onBlur={field.handleBlur} change={field.handleChange} />
                {error && <FieldError role="alert">{error}</FieldError>}
              </Field>
            )
          }}
        </form.Field>
        <form.Field name="hour">
          {(field) => {
            const error = fieldError(field.state.meta)

            return (
              <Field invalid={!!error}>
                <FieldLabel>Maintenance hour</FieldLabel>
                <NativeSelect
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.currentTarget.value)}
                >
                  {Array.from({ length: 24 }, (_, hour) => (
                    <option key={hour} value={String(hour)}>{format.clock(hour * 60)}</option>
                  ))}
                </NativeSelect>
                {error && <FieldError role="alert">{error}</FieldError>}
              </Field>
            )
          }}
        </form.Field>
        <form.Field name="frequency">
          {(field) => (
            <Field>
              <FieldLabel>Check every</FieldLabel>
              <NativeSelect
                value={field.state.value}
                onChange={(event) => field.handleChange(event.currentTarget.value)}
              >
                {[1, 6, 12, 24].map((hours) => (
                  <option key={hours} value={hours}>{hours} {hours === 1 ? "hour" : "hours"}</option>
                ))}
              </NativeSelect>
            </Field>
          )}
        </form.Field>
      </div>
      {slugs.map((slug, index) => (
        <div className="flex flex-wrap items-end gap-3" key={slug}>
          <form.Field name={`overrides[${index}].mode`}>
            {(field) => (
              <Field>
                <FieldLabel>{humanize(slug)}</FieldLabel>
                <Mode value={field.state.value} change={field.handleChange} inherit />
              </Field>
            )}
          </form.Field>
          <form.Field name={`overrides[${index}].repository`}>
            {(field) => {
              const error = fieldError(field.state.meta)

              return (
                <Field invalid={!!error}>
                  <FieldLabel>Public GitHub repository</FieldLabel>
                  <Input
                    value={field.state.value}
                    placeholder={slug === "tide" ? "envoyos/tide" : "owner/repository"}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.currentTarget.value)}
                  />
                  {error && <FieldError role="alert">{error}</FieldError>}
                </Field>
              )
            }}
          </form.Field>
        </div>
      ))}
      <p>
        Automatic updates run one at a time. Permission or configuration changes need review. Saving clears the current
        schedule and requests a new check.
      </p>
      <Button className="justify-self-start" type="submit" disabled={disabled}>
        Save update policy
      </Button>
    </form>
  )
}

/**
 * Update candidates, rollbacks and the update policy of the managed apps.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AppUpdates({ host, send, disabled }: Props) {
  const format = useFormat()

  const updates = host.updates
  if (!updates) return <p>Waiting for the first host inventory.</p>

  const { policy, scheduled, items, approval } = updates
  const eligible = items.filter((item) => !item.blocked)
  const count = eligible.length
  const held = eligible.some((item) => restoring(host, item.id))

  return (
    <>
      <p>
        <span className="block font-medium">EnvoyOS {updates.platform}</span>
        {updates.at ? "Last checked " + format.when(updates.at, Date.now()) : "Waiting for a check"}{" "}
        <br />Maintenance starts at {format.clock(policy.hour * 60)} {policy.zone} and lasts one hour.
      </p>
      {host.managed.map((app) => {
        const prior = app.rollback
        if (!prior || app.status !== "active") return null
        return (
          <div key={app.id} className="grid gap-2 rounded-lg border border-hairline p-3">
            <strong>{humanize(app.slug)} {app.version}</strong>
            <p>
              Rolling back keeps current data. If the previous version can’t read it, EnvoyOS restores this release.
            </p>
            <Button
              className="justify-self-start"
              disabled={disabled || app.paused || restoring(host, app.id)}
              onClick={() => send({
                action: "review",
                source: "review:" + prior.digest,
                grants: prior.grants,
                label: new URL(app.origin).hostname.split(".")[0]
              })}
            >
              Review rollback to {prior.version}
            </Button>
          </div>
        )
      })}
      <details>
        <summary>Schedule and automatic updates</summary>
        <PolicyForm
          key={JSON.stringify(policy)}
          policy={policy}
          slugs={host.managed.map(({ slug }) => slug)}
          send={send}
          disabled={disabled}
        />
      </details>
      {updates.errors.map((message) => <p role="alert" key={message}>{message}</p>)}
      {items.map((item) => {
        const app = host.managed.find((row) => row.id === item.id)
        const failure = updates.failures.find((row) => row.digest === item.digest)

        return (
          <div className="grid gap-1 border-t pt-3" key={item.id}>
            <strong>{humanize(item.slug)} {item.current} → {item.version}</strong>
            <span>
              <span className="block text-xs text-fg-muted wrap-anywhere">{item.source}</span>
              {item.blocked?.message ?? (failure
                ? failure.attempts >= updateAttempts
                  ? "Paused after " + failure.attempts + " failed attempts. " + failure.message
                  : "Failed at the last attempt. " + failure.message + " Retrying at the next window."
                : item.automatic
                ? "Automatic"
                : "Ready for approval")}
            </span>
            {item.minimum && (
              <p>Requires EnvoyOS {item.minimum}{item.maximum ? " through " + item.maximum : " or later"}</p>
            )}
            {!!item.required.length && (
              <p>
                <span className="font-medium">New permissions</span> {item.required.join(", ")}
              </p>
            )}
            {!!item.removed.length && (
              <p>
                <span className="font-medium">Removed permissions</span> {item.removed.join(", ")}
              </p>
            )}
            {item.notes && <p className="whitespace-pre-wrap break-words">{item.notes}</p>}
            {app && (
              <Button
                className="justify-self-start"
                variant="ghost"
                disabled={disabled || scheduled || restoring(host, item.id)}
                onClick={() =>
                  send({
                    action: "review",
                    label: new URL(app.origin).hostname.split(".")[0],
                    source: "update:" + item.digest,
                    grants: item.grants
                  })}
              >
                Review {item.slug}
              </Button>
            )}
          </div>
        )
      })}
      {held && <p role="status">Finish application recovery in Applications before updating these apps.</p>}
      <div className="flex flex-wrap gap-2">
        <Button disabled={disabled || scheduled} onClick={() => send({ action: "scan" })}>Check app updates</Button>
        {scheduled ?
          <Button disabled={disabled} onClick={() => send({ action: "unschedule" })}>Cancel scheduled updates</Button> :
          count > 0 && (
            <>
              <Button
                disabled={disabled || held}
                onClick={() => send({ action: "updates", approval, scheduled: false })}
              >
                Install {count} eligible now
              </Button>
              <Button
                disabled={disabled || held}
                onClick={() => send({ action: "updates", approval, scheduled: true })}
              >
                Schedule {count} for maintenance
              </Button>
            </>
          )}
      </div>
    </>
  )
}
