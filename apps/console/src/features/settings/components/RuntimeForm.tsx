/**
 * How often the server reports, and how many requests a minute it takes.
 * @stability unstable
 * @since 0.0.1
 */
import {
  type ConfigurationEdit,
  type HostProviders,
  runtimeDefaults,
  runtimeKeys,
  runtimeLabels,
  type RuntimeSettings
} from "@envoyos/protocol/HostProviders"
import { Button } from "@envoyos/ui/button"
import { Field, FieldError } from "@envoyos/ui/field"
import { InfoTip } from "@envoyos/ui/info-tip"
import { NumberInput } from "@envoyos/ui/number-input"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"
import { useEffect } from "react"

import { fieldError } from "../../../lib/fieldError.ts"
import { RuntimeSettingsForm } from "../model/hostSettingsForm.ts"
import { StaleDraft } from "./StaleDraft.tsx"

type Key = keyof typeof RuntimeSettings.Type

const groups: ReadonlyArray<{
  readonly title: string
  readonly rows: ReadonlyArray<readonly [key: Key, name: string, hint: string]>
}> = [
  {
    title: "Requests per minute",
    rows: [
      ["installed", "Apps", "All installed apps together"],
      ["mcp", "AI tools", "Claude, Cursor and others that use your workspace"],
      ["webhooks", "Webhooks", "Services that send events here"]
    ]
  },
  { title: "Server", rows: [["refreshSeconds", "Report every", "How often the server sends its status"]] }
]

/**
 * Edits the host's runtime settings as a draft and sends the change through the host review.
 * @internal
 */
export function RuntimeForm({ status, disabled, draft, edited, discard, compare, review }: {
  status: typeof HostProviders.Type
  disabled: boolean
  /** The revision the open draft started at, if there is one. */
  draft: number | undefined
  edited: () => void
  discard: () => void
  compare: () => void
  review: (edit: typeof ConfigurationEdit.Type) => void
}) {
  const current = status.runtime ?? runtimeDefaults
  const stale = draft !== undefined && draft !== status.revision

  const form = useForm({
    defaultValues: Schema.encodeSync(RuntimeSettingsForm)(current),
    validators: { onChange: Schema.toStandardSchemaV1(RuntimeSettingsForm) },
    onSubmit: ({ value }) => {
      if (stale || disabled) return

      review({
        action: "runtime",
        settings: Schema.decodeSync(RuntimeSettingsForm)(value),
        revision: status.revision
      })
    }
  })

  // Without a draft the form follows the applied values.
  useEffect(() => {
    if (draft === undefined) form.reset(Schema.encodeSync(RuntimeSettingsForm)(current))
  }, [current, draft, form])

  const input = (key: Key) => (
    <form.Field name={key}>
      {(field) => {
        const error = fieldError(field.state.meta)

        return (
          <Field className="grid justify-items-end gap-1" invalid={!!error}>
            <NumberInput
              className="w-36"
              aria-label={runtimeLabels[key]}
              {...key === "refreshSeconds" && { unit: "sec" }}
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
      className="grid gap-6"
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      {groups.map(({ title, rows }) => (
        <SettingsList
          key={title}
          level={3}
          title={title === "Server" ? title : (
            <span className="flex items-center gap-1">
              {title}
              <InfoTip label="About request limits">
                Requests over a limit wait or fail. Raise one when an app or tool reports too many requests. The server
                restarts to apply it.
              </InfoTip>
            </span>
          )}
        >
          {rows.map(([key, name, hint]) => (
            <SettingsRow key={key} className="flex-nowrap [&>div:first-child]:basis-24" title={name} hint={hint}>
              {input(key)}
            </SettingsRow>
          ))}
        </SettingsList>
      ))}
      {stale && <StaleDraft compare={compare} />}
      <form.Subscribe selector={(state) => state.values}>
        {(values) => {
          const changed = runtimeKeys.some((key) => values[key] !== String(current[key]))

          if (!changed) return null

          return (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button type="button" variant="ghost" onClick={discard}>Discard changes</Button>
              <Button type="submit" disabled={disabled || stale}>Review changes</Button>
            </div>
          )
        }}
      </form.Subscribe>
    </form>
  )
}
