/**
 * The model dialog's rarely changed settings: its name, limits, abilities and the data it may receive.
 * @stability unstable
 * @since 0.0.1
 */
import { EmbeddingDimension, Mode, Privacy } from "@envoyos/protocol/ai/Profiles"
import { Checkbox } from "@envoyos/ui/checkbox"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { useFormat } from "@envoyos/ui/format-provider"
import { InfoTip } from "@envoyos/ui/info-tip"
import { Input } from "@envoyos/ui/input"
import { Switch } from "@envoyos/ui/switch"
import type { ReactNode } from "react"

import { Choice } from "../../../components/Choice.tsx"
import { fieldError } from "../../../lib/fieldError.ts"
import { humanize } from "../../../lib/humanize.ts"
import type { ModelForm } from "../hooks/useModelForm.ts"

const modeNames: Record<typeof Mode.Type, string> = {
  text: "Text",
  structured: "Return data",
  embedding: "Search vectors",
  vision: "Read images",
  transcription: "Transcribe audio",
  image: "Create images",
  rerank: "Rank results"
}

const limits = [["context", "Context tokens"], ["maxTokens", "Answer tokens"], ["concurrency", "At once"]] as const

function Group({ label, tip, error, children }: {
  label: string
  tip?: ReactNode
  error?: string | undefined
  children: ReactNode
}) {
  return (
    <Field invalid={!!error}>
      <fieldset className="grid min-w-0 gap-2">
        <legend className="mb-2 flex items-center gap-1 text-[13px] font-medium text-fg">{label}{tip}</legend>
        <div className="grid grid-cols-2 gap-x-3 gap-y-2.5 sm:grid-cols-3">{children}</div>
      </fieldset>
      {error && <FieldError role="alert">{error}</FieldError>}
    </Field>
  )
}

function Option({ label, checked, disabled = false, change }: {
  label: string
  checked: boolean
  disabled?: boolean
  change: (checked: boolean) => void
}) {
  return (
    <label className={"flex min-w-0 items-center gap-2 text-[13px] " + (disabled ? "opacity-45" : "cursor-pointer")}>
      <Checkbox disabled={disabled} checked={checked} onCheckedChange={(value) => change(value === true)} />
      <span className="truncate">{label}</span>
    </label>
  )
}

const toggled = <Item,>(items: ReadonlyArray<Item>, item: Item, checked: boolean) =>
  checked ? [...items, item] : items.filter((value) => value !== item)

/**
 * The vector length of an embedding model, which search needs before it can use the model.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function VectorSize({ form }: { form: ModelForm["form"] }) {
  const format = useFormat()

  return (
    <form.Field name="dimension">
      {(field) => (
        <Choice
          label="Vector size"
          value={field.state.value}
          change={field.handleChange}
          options={EmbeddingDimension.literals.map((size) => ({
            id: String(size),
            name: format.number(size) + " dimensions"
          }))}
          error={fieldError(field.state.meta)}
        />
      )}
    </form.Field>
  )
}

/**
 * The settings under "More options". `named` hides the name, for a profile whose name cannot change.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ModelOptions({ form, provider, named }: {
  form: ModelForm["form"]
  provider: ModelForm["provider"]
  named: boolean
}) {
  const local = provider === "ollama"
  const modes = Mode.literals.filter((mode) =>
    provider === "openai" ||
    mode !== "image" && mode !== "transcription" && !(provider === "anthropic" && mode === "embedding")
  )

  return (
    <div className="grid gap-5 pb-1">
      {!named && (
        <form.Field name="name">
          {(field) => (
            <Field invalid={!!fieldError(field.state.meta)}>
              <FieldLabel>Name</FieldLabel>
              <Input
                maxLength={128}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.currentTarget.value)}
              />
              {fieldError(field.state.meta) && <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>}
            </Field>
          )}
        </form.Field>
      )}
      <div className="grid grid-cols-3 items-start gap-3">
        {limits.map(([name, label]) => (
          <form.Field key={name} name={name}>
            {(field) => (
              <Field className="min-w-0" invalid={!!fieldError(field.state.meta)}>
                <FieldLabel>{label}</FieldLabel>
                <Input
                  className="tabular-nums"
                  inputMode="numeric"
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.currentTarget.value)}
                />
                {fieldError(field.state.meta) && <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>}
              </Field>
            )}
          </form.Field>
        ))}
      </div>
      <form.Field name="modes">
        {(field) => (
          <Group label="What it can do" error={fieldError(field.state.meta)}>
            {modes.map((mode) => (
              <Option
                key={mode}
                label={modeNames[mode]}
                checked={field.state.value.includes(mode)}
                change={(checked) => field.handleChange(toggled(field.state.value, mode, checked))}
              />
            ))}
            {([["streaming", "Stream answers"], ["tools", "Use tools"]] as const).map(([name, label]) => (
              <form.Field key={name} name={name}>
                {(toggle) => <Option label={label} checked={toggle.state.value} change={toggle.handleChange} />}
              </form.Field>
            ))}
          </Group>
        )}
      </form.Field>
      <form.Field name="privacy">
        {(field) => (
          <Group
            label="Data it may receive"
            error={fieldError(field.state.meta)}
            tip={
              <InfoTip label="About data classes">
                Apps label what they send. The model only gets the classes you allow here. Private and restricted data
                stays on local models.
              </InfoTip>
            }
          >
            {Privacy.literals.map((item) => (
              <Option
                key={item}
                label={humanize(item)}
                disabled={!local && (item === "private" || item === "restricted") && !field.state.value.includes(item)}
                checked={field.state.value.includes(item)}
                change={(checked) => field.handleChange(toggled(field.state.value, item, checked))}
              />
            ))}
          </Group>
        )}
      </form.Field>
      <form.Field name="enabled">
        {(field) => (
          <Field invalid={!!fieldError(field.state.meta)}>
            <label className="flex items-center justify-between gap-3 text-[13px] font-medium">
              Available to apps
              <Switch
                checked={field.state.value}
                onCheckedChange={(checked) => {
                  field.handleChange(checked === true)
                  field.handleBlur()
                }}
              />
            </label>
            {fieldError(field.state.meta) && <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>}
          </Field>
        )}
      </form.Field>
    </div>
  )
}
