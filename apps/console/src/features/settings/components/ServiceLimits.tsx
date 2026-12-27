/**
 * These preferences use the host's review, restart and rollback flow.
 * @stability unstable
 * @since 0.0.1
 */
import {
  type ConfigurationEdit,
  configurationPlan,
  type HostProviders,
  serviceDefaults
} from "@envoyos/protocol/HostProviders"
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { Field, FieldError } from "@envoyos/ui/field"
import { useFormat } from "@envoyos/ui/format-provider"
import { InfoTip } from "@envoyos/ui/info-tip"
import { NumberInput } from "@envoyos/ui/number-input"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { Skeleton } from "@envoyos/ui/skeleton"
import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"
import { useEffect } from "react"

import { Choice } from "../../../components/Choice.tsx"
import { fieldError } from "../../../lib/fieldError.ts"
import { deliveryStatusAtom } from "../../observability/atoms/delivery.ts"
import { ServiceLimitsForm } from "../model/hostSettingsForm.ts"
import { StaleDraft } from "./StaleDraft.tsx"

const caches = [
  { id: "environment", name: "Server default" },
  { id: "disabled", name: "In memory" },
  { id: "managed", name: "Its own Valkey" }
]

function ExportStatus() {
  const result = useAtomValue(deliveryStatusAtom)
  const refresh = useAtomRefresh(deliveryStatusAtom)
  const format = useFormat()
  if (result._tag === "Initial") {
    return (
      <Skeleton loading label="Checking delivery">
        <span>1,000 sent since the last start, 0 dropped.</span>
      </Skeleton>
    )
  }
  if (result._tag === "Failure") {
    return (
      <span>
        Couldn’t read how much was sent. <Button type="button" variant="link" onClick={refresh}>Try again</Button>
      </span>
    )
  }
  const { counts, provider } = result.value
  if (provider === "local") return "Nothing is sent. Logs stay on this server."

  const exported = (counts.logs_exported ?? 0) + (counts.traces_exported ?? 0) + (counts.metrics_exported ?? 0)
  const dropped = (counts.logs_dropped ?? 0) + (counts.traces_dropped ?? 0) + (counts.metrics_dropped ?? 0)

  return (
    <span>
      {format.number(exported)} sent since the last start,{" "}
      <span className={dropped ? "text-warning-fg" : undefined}>{format.number(dropped)} dropped.</span>
      {dropped > 0 && " Raise the limit, or check Monitoring."}
    </span>
  )
}

/**
 * Edits the host's service limits and sends the change through the host review.
 * @internal
 */
export function ServiceLimits({ status, disabled, draft, edited, discard, compare, review }: {
  status: typeof HostProviders.Type
  disabled: boolean
  /** The revision the open draft started at, if there is one. */
  draft: number | undefined
  edited: () => void
  discard: () => void
  compare: () => void
  review: (edit: typeof ConfigurationEdit.Type) => void
}) {
  const current = status.services ?? serviceDefaults
  const stale = draft !== undefined && draft !== status.revision
  const form = useForm({
    defaultValues: Schema.encodeSync(ServiceLimitsForm)(current),
    validators: { onChange: Schema.toStandardSchemaV1(ServiceLimitsForm) },
    onSubmit: ({ value }) => {
      const edit = {
        action: "services",
        revision: status.revision,
        settings: Schema.decodeSync(ServiceLimitsForm)(value)
      } as const
      if (!disabled && !stale && configurationPlan(status, edit)) review(edit)
    }
  })

  // Without a draft the form follows the applied values.
  useEffect(() => {
    if (draft === undefined) form.reset(Schema.encodeSync(ServiceLimitsForm)(current))
  }, [current, draft, form])

  const limit = (name: "historySize" | "exportPerMinute", label: string) => (
    <form.Field name={name}>
      {(field) => {
        const error = fieldError(field.state.meta)

        return (
          <Field className="grid justify-items-end gap-1" invalid={!!error}>
            <NumberInput
              className="w-36"
              aria-label={label}
              value={field.state.value === "" ? null : Number(field.state.value)}
              disabled={disabled}
              onBlur={field.handleBlur}
              onValueChange={(value) => {
                const next = value === null ? "" : String(value)
                if (next === field.state.value) return

                field.handleChange(next)
                edited()
              }}
            />
            {error && <FieldError role="alert">{error}</FieldError>}
          </Field>
        )
      }}
    </form.Field>
  )

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <SettingsList level={3} title="Cache and logs">
        <SettingsRow
          className="flex-nowrap [&>div:first-child]:basis-24"
          title={
            <>
              Cache
              <InfoTip label="About the cache">
                A cache answers repeated reads faster. Its own Valkey uses up to 128 MB of memory. Changing this empties
                the cache.
              </InfoTip>
            </>
          }
          hint="Speeds up repeated reads"
        >
          <form.Field name="cache">
            {(field) => (
              <div className="w-36">
                <Choice
                  labelHidden
                  label="Cache"
                  options={caches}
                  value={field.state.value}
                  disabled={disabled}
                  change={(cache) => {
                    if (!Schema.is(ServiceLimitsForm.fields.cache)(cache)) return

                    field.handleChange(cache)
                    edited()
                  }}
                />
              </div>
            )}
          </form.Field>
        </SettingsRow>
        <SettingsRow
          className="flex-nowrap [&>div:first-child]:basis-24"
          title="Kept in memory"
          hint="Newest log entries of each kind, until a restart"
        >
          {limit("historySize", "Kept in memory")}
        </SettingsRow>
        <SettingsRow
          className="flex-nowrap [&>div:first-child]:basis-24"
          title="Sent each minute"
          hint={<ExportStatus />}
        >
          {limit("exportPerMinute", "Sent each minute")}
        </SettingsRow>
      </SettingsList>
      {stale && <StaleDraft compare={compare} />}
      {draft !== undefined && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button type="button" variant="ghost" onClick={discard}>Discard changes</Button>
          <Button type="submit" disabled={disabled || stale}>Review changes</Button>
        </div>
      )}
    </form>
  )
}
