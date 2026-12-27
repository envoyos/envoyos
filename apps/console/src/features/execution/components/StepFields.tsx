/**
 * What one automation step needs from the owner.
 * @stability unstable
 * @since 0.0.1
 */
import type { Rule, Step } from "@envoyos/protocol/Automation"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { Input } from "@envoyos/ui/input"
import { NumberInput } from "@envoyos/ui/number-input"
import { Switch } from "@envoyos/ui/switch"
import { useState } from "react"

import { Choice } from "../../../components/Choice.tsx"
import { humanize } from "../../../lib/humanize.ts"
import { fieldName, type RuleAction, type Trigger } from "../model/ruleCatalog.ts"
import { actionInputs } from "../model/ruleDraft.ts"

const units = [
  { id: "seconds", name: "Seconds", seconds: 1 },
  { id: "minutes", name: "Minutes", seconds: 60 },
  { id: "hours", name: "Hours", seconds: 3600 }
] as const

// The longest unit that keeps the number whole.
const unitOf = (seconds: number) => units.findLast((unit) => seconds % unit.seconds === 0) ?? units[0]

function WaitFields({ seconds, change }: { seconds: number; change: (seconds: number) => void }) {
  // The owner's own unit stays while they type, so 60 minutes does not turn into 1 hour under the cursor.
  const [unit, setUnit] = useState<typeof units[number]>(() => unitOf(seconds))

  return (
    <div className="grid grid-cols-2 gap-3 @min-[540px]:max-w-80">
      <Field>
        <FieldLabel>For</FieldLabel>
        <NumberInput
          aria-label="Wait for"
          value={seconds / unit.seconds}
          min={1}
          max={86_400 / unit.seconds}
          onValueChange={(value) => change(Math.round((value ?? 1) * unit.seconds))}
        />
      </Field>
      <Choice
        label="Unit"
        value={unit.id}
        options={units.map(({ id, name }) => ({ id, name }))}
        change={(id) => {
          const next = units.find((each) => each.id === id)
          if (!next) return

          setUnit(next)
          change(Math.min(86_400, seconds / unit.seconds * next.seconds))
        }}
      />
    </div>
  )
}

const unset = "unset"

/**
 * The fields of one step. A step that needs nothing renders nothing.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function StepFields({ step, action, rule, trigger, fields, problem, change }: {
  step: typeof Step.Type
  action: RuleAction
  rule: typeof Rule.Type
  trigger: Trigger | undefined
  fields: ReadonlyArray<string>
  /** What the step still needs, shown under the field that lacks it. */
  problem: string | undefined
  change: (step: typeof Step.Type) => void
}) {
  const options = fields.map((field) => ({ id: field, name: fieldName(field, trigger, rule.steps) }))

  switch (step._tag) {
    case "notify":
      return (
        <Field invalid={!!problem}>
          <FieldLabel>Message</FieldLabel>
          <Input
            aria-label="Message"
            className="h-8"
            maxLength={128}
            value={step.title}
            aria-invalid={!!problem || undefined}
            onChange={(event) => change({ ...step, title: event.currentTarget.value })}
          />
          {problem && <FieldError role="alert">{problem}</FieldError>}
        </Field>
      )
    case "approval":
      return (
        <Field className="@min-[540px]:max-w-40">
          <FieldLabel>Wait for my answer</FieldLabel>
          <NumberInput
            aria-label="Wait for my answer"
            unit="min"
            value={step.minutes}
            min={1}
            max={1440}
            onValueChange={(minutes) => change({ ...step, minutes: minutes ?? 1 })}
          />
        </Field>
      )
    case "wait":
      return <WaitFields seconds={step.seconds} change={(seconds) => change({ ...step, seconds })} />
    case "scan":
    case "ocr": {
      const collections = trigger?.app.collections ?? []

      return (
        <>
          {collections.length > 1 && (
            <Choice
              label="Folder"
              value={step.collection}
              options={collections.map((id) => ({ id, name: humanize(id) }))}
              change={(collection) => change({ ...step, collection })}
            />
          )}
          <label className="flex min-h-7 items-center justify-between gap-3 text-[13px] text-fg-muted">
            An outside service may read the file
            <Switch checked={step.consent} onCheckedChange={(consent) => change({ ...step, consent })} />
          </label>
        </>
      )
    }
    case "generate":
      return (
        <div className="grid items-start gap-3 @min-[540px]:grid-cols-2">
          <Choice
            label="From"
            value={step.field}
            options={options}
            error={problem}
            change={(field) => change({ ...step, field })}
          />
          <Choice
            label="Models"
            value={step.privacy}
            options={[
              { id: "private", name: "On this server only" },
              { id: "confidential", name: "Outside models too" }
            ]}
            change={(id) => change({ ...step, privacy: id === "private" ? "private" : "confidential" })}
          />
        </div>
      )
    case "operation":
    case "connection": {
      const inputs = actionInputs(action.input)
      if (!inputs.length) return null

      return (
        <div className="grid items-start gap-3 @min-[540px]:grid-cols-2">
          {inputs.map(({ key, required }) => (
            <Choice
              key={key}
              label={humanize(key)}
              value={step.mapping[key] ?? (required ? "" : unset)}
              options={required ? options : [{ id: unset, name: "Leave empty" }, ...options]}
              error={problem && required && !fields.includes(step.mapping[key] ?? "") ? "Choose a value." : undefined}
              change={(field) => {
                const { [key]: _, ...rest } = step.mapping
                change({ ...step, mapping: field === unset ? rest : { ...rest, [key]: field } })
              }}
            />
          ))}
        </div>
      )
    }
  }
}
