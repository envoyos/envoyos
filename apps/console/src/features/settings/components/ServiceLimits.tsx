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
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { Input } from "@envoyos/ui/input"
import { NativeSelect } from "@envoyos/ui/native-select"
import { Skeleton } from "@envoyos/ui/skeleton"
import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"
import { useEffect } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import { deliveryStatusAtom } from "../../observability/atoms/delivery.ts"
import { ServiceLimitsForm } from "../model/hostSettingsForm.ts"
import { StaleDraft } from "./StaleDraft.tsx"

function ExportStatus() {
  const result = useAtomValue(deliveryStatusAtom)
  const refresh = useAtomRefresh(deliveryStatusAtom)
  if (result._tag === "Initial") {
    return (
      <Skeleton loading label="Checking delivery">
        <p>Since startup, 1,000 exported and 0 dropped.</p>
      </Skeleton>
    )
  }
  if (result._tag === "Failure") {
    return (
      <p>
        Delivery unavailable. <Button type="button" variant="ghost" onClick={refresh}>Retry</Button>
      </p>
    )
  }
  const { counts, provider } = result.value
  if (provider === "local") return <p>Local diagnostics only. Nothing goes to a collector.</p>
  const exported = (counts.logs_exported ?? 0) + (counts.traces_exported ?? 0) + (counts.metrics_exported ?? 0)
  const dropped = (counts.logs_dropped ?? 0) + (counts.traces_dropped ?? 0) + (counts.metrics_dropped ?? 0)
  return (
    <p>
      Since startup, {exported.toLocaleString()} exported and{" "}
      <span className={dropped ? "text-warning-fg" : undefined}>{dropped.toLocaleString()} dropped.</span>
      {dropped > 0 && " Check the connection, permissions and export limit."}
    </p>
  )
}

type Values = typeof ServiceLimitsForm.Encoded

/** @internal */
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
  const { operator } = useScreen()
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
          <Field className="grid gap-1" invalid={!!error}>
            <FieldLabel>{label}</FieldLabel>
            <Input
              type="number"
              value={field.state.value}
              disabled={disabled}
              onBlur={field.handleBlur}
              onChange={(event) => {
                field.handleChange(event.target.value)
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
      className="grid gap-3 border-t border-hairline pt-4 text-sm"
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <h3 className="font-medium text-ink">Cache and telemetry</h3>
      <form.Field name="cache">
        {(field) => (
          <label className="grid gap-1">
            Read cache
            <NativeSelect
              value={field.state.value}
              disabled={disabled}
              onChange={(event) => {
                field.handleChange(event.target.value as Values["cache"])
                edited()
              }}
            >
              <option value="environment">Deployment default</option>
              <option value="disabled">In memory</option>
              <option value="managed">Private Valkey</option>
            </NativeSelect>
          </label>
        )}
      </form.Field>
      <form.Subscribe selector={(state) => state.values.cache}>
        {(cache) => (
          <p className="text-xs text-fg-muted">
            {cache === "managed" ?
              "EnvoyOS starts Valkey on a private network with a 128 MB memory limit and generates its password." :
              "A fresh installation caches reads in memory. Switching away from private Valkey discards its cache."}
          </p>
        )}
      </form.Subscribe>
      <div className="grid gap-3 @min-[520px]:grid-cols-2">
        {limit("historySize", "Local records per signal")}
        {limit("exportPerMinute", "Export limit per minute")}
      </div>
      <div className="grid gap-1 text-xs text-fg-muted">
        <p>
          Local history keeps the newest entries until restart. Each process shares its export limit across logs, spans
          and metric points. Excess records are dropped.
        </p>
        {!operator.preview && <ExportStatus />}
      </div>
      {stale && <StaleDraft revision={status.revision} compare={compare} />}
      <form.Subscribe selector={(state) => state.canSubmit}>
        {(valid) => (
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" variant="secondary" disabled={disabled || stale || !valid}>
              Review service settings
            </Button>
            {draft !== undefined && <Button type="button" variant="ghost" onClick={discard}>Discard draft</Button>}
          </div>
        )}
      </form.Subscribe>
    </form>
  )
}
