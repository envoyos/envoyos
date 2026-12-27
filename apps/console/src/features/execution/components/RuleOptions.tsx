/**
 * The parts of an automation most rules leave alone: a condition, limits and the event's version.
 * @stability unstable
 * @since 0.0.1
 */
import type { Rule } from "@envoyos/protocol/Automation"
import { Disclosure } from "@envoyos/ui/collapsible"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { Input } from "@envoyos/ui/input"
import { NumberInput } from "@envoyos/ui/number-input"

import { Choice } from "../../../components/Choice.tsx"
import { fieldName, type Trigger } from "../model/ruleCatalog.ts"

const always = "always"

/**
 * "More options". It opens by itself when the rule already has a condition, so an edit never hides one. The event
 * version shows only when the app publishes several, and the AI limit only when a step writes with AI.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RuleOptions({ rule, trigger, fields, checked, change }: {
  rule: typeof Rule.Type
  trigger: Trigger | undefined
  fields: ReadonlyArray<string>
  checked: boolean
  change: (rule: typeof Rule.Type) => void
}) {
  const { filter, ...unfiltered } = rule
  const versions = trigger?.app.events.filter((event) => event.name === trigger.name) ?? []
  const newest = Math.max(...versions.map((event) => event.version))
  const missing = checked && filter !== undefined && !filter.equals

  return (
    <Disclosure label="More options" defaultOpen={filter !== undefined}>
      <div className="grid items-start gap-3 rounded-xl border border-hairline p-4 @min-[540px]:grid-cols-2">
        <Choice
          label="Only when"
          value={filter?.field ?? always}
          options={[
            { id: always, name: "Every time" },
            ...fields.map((field) => ({ id: field, name: fieldName(field, trigger, rule.steps) }))
          ]}
          change={(field) =>
            change(field === always ? unfiltered : { ...rule, filter: { field, equals: filter?.equals ?? "" } })}
        />
        {filter ?
          (
            <Field invalid={missing}>
              <FieldLabel>Is</FieldLabel>
              <Input
                aria-label="Is"
                className="h-8"
                maxLength={128}
                value={filter.equals}
                aria-invalid={missing || undefined}
                onChange={(event) =>
                  change({ ...rule, filter: { field: filter.field, equals: event.currentTarget.value } })}
              />
              {missing && <FieldError role="alert">Write the value to look for.</FieldError>}
            </Field>
          ) :
          <span className="hidden @min-[540px]:block" />}
        <Field>
          <FieldLabel>Most runs in a day</FieldLabel>
          <NumberInput
            aria-label="Most runs in a day"
            value={rule.daily}
            min={1}
            max={10_000}
            onValueChange={(daily) => change({ ...rule, daily: daily ?? 1 })}
          />
        </Field>
        {rule.steps.some((step) => step._tag === "generate") && (
          <Field>
            <FieldLabel>Most AI spend in a run</FieldLabel>
            <NumberInput
              aria-label="Most AI spend in a run"
              unit="USD"
              value={rule.maxCost / 1_000_000}
              min={0.01}
              max={1_000}
              step={0.05}
              onValueChange={(cost) => change({ ...rule, maxCost: Math.round((cost ?? 0.01) * 1_000_000) })}
            />
          </Field>
        )}
        {versions.length > 1 && (
          <Choice
            label="Event version"
            value={String(rule.version)}
            options={versions.map(({ version }) => ({
              id: String(version),
              name: version === newest ? version + ", newest" : String(version)
            }))}
            change={(version) => change({ ...rule, version: Number(version) })}
          />
        )}
      </div>
    </Disclosure>
  )
}
