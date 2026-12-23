/**
 * The automation rule editor: trigger, filter, steps and limits, checked by a dry run before saving.
 * @stability unstable
 * @since 0.0.1
 */
import { type AutomationPreview, type Change, type Inventory, Rule, Step } from "@envoyos/protocol/Automation"
import { Badge } from "@envoyos/ui/badge"
import { Button } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { ChevronRightIcon, PlusIcon, Trash2Icon, ZapIcon } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger } from "@envoyos/ui/select"
import { Switch } from "@envoyos/ui/switch"
import { useForm, useStore } from "@tanstack/react-form"
import { Schema } from "effect"
import { useState } from "react"

import { Choice as SharedChoice } from "../../../components/Choice.tsx"
import { Confirm } from "../../../components/Confirm.tsx"
import { humanize } from "../../../lib/humanize.ts"
import { operationMarks, previewSummary } from "../model/ruleReview.ts"
import { catalogOptionId, nextStepId, removeStep, stepReference } from "../model/ruleSteps.ts"
import { triggerName } from "../model/triggerName.ts"

// A version is named only when the catalog offers more than one of the same event or operation.
function versionLabel(label: string, versions: number, version: number) {
  return versions > 1 ? label + " version " + version : label
}

// A field names an event field, or a step's output as `<step id>.<field>`, which reads as that step's position.
function fieldOption(field: string, steps: ReadonlyArray<Action>): [string, string] {
  const reference = stepReference(field)
  const position = reference ? steps.findIndex((step) => step.id === reference.step) : -1
  return [
    field,
    reference && position >= 0 ? "Step " + (position + 1) + " (" + humanize(reference.field) + ")" : humanize(field)
  ]
}

type Catalog = typeof Inventory.Type
type Action = typeof Step.Type

// The editor's selects read as small labelled fields, like its inputs.
function Choice({ label, value, options, select }: {
  label: string
  value: string
  options: ReadonlyArray<[string, string]>
  select: (value: string) => void
}) {
  return (
    <div className="min-w-0 text-xs text-fg-muted">
      <SharedChoice
        label={label}
        value={value}
        options={options.map(([id, name]) => ({ id, name }))}
        change={select}
      />
    </div>
  )
}

const validStep = Schema.is(Step)

/**
 * A rule a dry run checked, and what the server said it would do.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Checked {
  readonly rule: typeof Rule.Type
  readonly preview: typeof AutomationPreview.Type
}

// One field holds the whole rule, so each step edit replaces it and the schema checks the result.
const RuleForm = Schema.toStandardSchemaV1(Schema.toType(Schema.Struct({ rule: Rule })))

/**
 * Edit a rule, dry-run it and save it. Save stays disabled until a dry run checked the current draft. Each step that
 * changes data or asks the owner says so, in the add-step menu and on its header.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RuleEditor(
  { apps, initial, cancel, checked, act, error, busy }: {
    apps: Catalog["apps"]
    initial: Catalog["definitions"][number] | undefined
    cancel: () => void
    checked: Checked | undefined
    act: (input: Extract<typeof Change.Type, { _tag: "save" | "preview" }>) => void
    error: string
    busy: boolean
  }
) {
  const triggers = apps.flatMap((app) => app.events.map((event) => ({ ...event, app })))
  const draft: typeof Rule.Type = initial?.definition ?? {
    name: "",
    source: triggers[0]?.app.id ?? "",
    topic: triggers[0]?.name ?? "",
    version: triggers[0]?.version ?? 1,
    daily: 25,
    maxCost: 0,
    steps: []
  }
  const form = useForm({
    defaultValues: { rule: draft },
    validators: { onMount: RuleForm, onChange: RuleForm }
  })
  const rule = useStore(form.store, (state) => state.values.rule)
  const { filter } = rule
  const format = useFormat()
  const ruleValid = useStore(form.store, (state) => state.isValid)
  const set = (next: typeof Rule.Type) => form.setFieldValue("rule", next)
  const usesModel = rule.steps.some((step) => step._tag === "generate")
  const trigger = triggers.find((item) =>
    item.app.id === rule.source && item.name === rule.topic && item.version === rule.version
  )
  const fields = ["id", "revision", ...trigger?.fields.map((field) => "event." + field) ?? []]
  const operations = apps.flatMap((app) => app.operations.map((operation) => ({ ...operation, app })))
  const operationOf = (step: Extract<Action, { _tag: "operation" }>) =>
    operations.find((item) => item.app.id === step.app && item.name === step.operation && item.version === step.version)
  // Each entry is an option id, its label, the step it adds and the marks it shows.
  const actions: Array<[string, string, Action, ReadonlyArray<string>?]> = [
    ["notify", "Notify owner", { _tag: "notify", id: "", title: "" }],
    ["approval", "Request approval", { _tag: "approval", id: "", minutes: 30 }],
    ["wait", "Wait", { _tag: "wait", id: "", seconds: 60 }]
  ]

  if (trigger?.name === "storage.object.created" && trigger.app.grants.includes("storage.processing.run")) {
    for (const kind of ["scan", "ocr"] as const) {
      actions.push([kind, kind === "scan" ? "Scan file" : "Extract text", {
        _tag: kind,
        id: "",
        collection: trigger.app.collections[0] ?? "",
        consent: false
      }])
    }
  }

  for (const operation of operations) {
    const versions =
      operations.filter((other) => other.app.id === operation.app.id && other.name === operation.name).length

    actions.push([
      catalogOptionId(operation.app.id, operation.name, operation.version),
      versionLabel(operation.title + " (" + operation.app.name + ")", versions, operation.version),
      {
        _tag: "operation",
        id: "",
        app: operation.app.id,
        operation: operation.name,
        version: operation.version,
        mapping: {}
      },
      operationMarks(operation)
    ])
  }

  for (const role of trigger?.app.roles ?? []) {
    actions.push(["model." + role, "Generate with " + humanize(role), {
      _tag: "generate",
      id: "",
      role,
      privacy: "private",
      field: ""
    }])
  }

  for (const connection of trigger?.app.connections ?? []) {
    actions.push([
      connection.binding + "." + connection.operation,
      humanize(connection.operation) + " (" + connection.slot + ")",
      {
        _tag: "connection",
        id: "",
        binding: connection.binding,
        revision: connection.revision,
        operation: connection.operation,
        mapping: {}
      }
    ])
  }

  const patch = (value: Partial<typeof Rule.Type>) => set({ ...rule, ...value })
  const valid = trigger && ruleValid
  const current = checked?.rule === rule ? checked : undefined
  const invalidStep = rule.steps.findIndex((step) => !validStep(step))
  const guidance = () => {
    if (current) return ""
    if (!trigger) return "Choose an available trigger."
    if (!rule.steps.length) return ""
    if (!rule.name) return "Enter a name."
    if (filter && !filter.equals) return "Enter a value for the condition."
    if (invalidStep >= 0) return "Check the fields of step " + (invalidStep + 1) + "."
    if (!valid) return "Check the run limits."

    return "Select Dry run to check the rule."
  }
  const review = current &&
    previewSummary(
      current.preview,
      rule,
      operationOf,
      (app) => apps.find((item) => item.id === app)?.name ?? app,
      format
    )

  // Each step reads the event's fields and the outputs of the steps before it.
  const fieldsBefore: Array<ReadonlyArray<string>> = [fields]
  for (const step of rule.steps) {
    const output = step._tag === "operation" ? operationOf(step)?.output.properties : undefined
    const produced = [
      ...output && typeof output === "object" ? Object.keys(output).map((key) => step.id + "." + key) : [],
      ...step._tag === "ocr" || step._tag === "generate" ? [step.id + ".text"] : []
    ]

    fieldsBefore.push([...fieldsBefore.at(-1)!, ...produced])
  }

  // The typed text stays as entered, so "0." survives until the next digit.
  const [limit, setLimit] = useState(String(rule.maxCost / 1000000))

  // Another event has other fields, so a trigger change that drops the steps asks first.
  const [discard, setDiscard] = useState<typeof Rule.Type>()
  const retrigger = (next: typeof Rule.Type) => rule.steps.length ? setDiscard(next) : set(next)

  return (
    <div className="grid min-w-0 gap-5">
      <label className="grid gap-1.5 text-xs text-fg-muted">
        Name<Input
          value={rule.name}
          placeholder="Import scanned documents"
          maxLength={128}
          onChange={(event) => patch({ name: event.target.value })}
        />
      </label>
      <div className="relative grid min-w-0 gap-4 pl-9 before:absolute before:inset-y-4 before:left-3 before:w-px before:bg-hairline">
        <section className="relative grid min-w-0 gap-3 rounded-xl border border-hairline p-4">
          <span className="absolute top-3 -left-[37px] grid size-6 place-items-center rounded-full bg-bg">
            <ZapIcon size={15} className="text-accent" />
          </span>
          <Choice
            label="Trigger"
            value={catalogOptionId(rule.source, rule.topic, rule.version)}
            options={triggers.map((item) => [
              catalogOptionId(item.app.id, item.name, item.version),
              versionLabel(
                triggerName(item.name, item.app.name),
                triggers.filter((other) => other.app.id === item.app.id && other.name === item.name).length,
                item.version
              )
            ])}
            select={(id) => {
              const next = triggers.find((item) => catalogOptionId(item.app.id, item.name, item.version) === id)
              if (!next || next === trigger) return

              // Another version of the same event keeps the steps and the condition the owner built.
              if (next.app.id === rule.source && next.name === rule.topic) {
                patch({ version: next.version })
                return
              }

              retrigger({
                source: next.app.id,
                topic: next.name,
                version: next.version,
                name: rule.name,
                daily: rule.daily,
                maxCost: rule.maxCost,
                steps: []
              })
            }}
          />
          {!filter ?
            (
              <Button
                size="sm"
                variant="ghost"
                className="justify-self-start -ml-2 text-fg-muted"
                onClick={() => patch({ filter: { field: fields[2] ?? "id", equals: "" } })}
              >
                <PlusIcon />Add condition
              </Button>
            ) :
            (
              <div className="grid min-w-0 gap-3 @min-[540px]:grid-cols-2">
                <Choice
                  label="Only when"
                  options={[
                    ["any", "All events"],
                    ...fields.map((field) => fieldOption(field, rule.steps))
                  ]}
                  value={filter.field}
                  select={(field) => {
                    const { filter: previous, ...rest } = rule
                    set(field === "any" ? rest : { ...rest, filter: { field, equals: previous?.equals ?? "" } })
                  }}
                />
                <label className="grid min-w-0 gap-1.5 text-xs text-fg-muted">
                  Equals<Input
                    value={filter.equals}
                    onChange={(event) => patch({ filter: { field: filter.field, equals: event.target.value } })}
                  />
                </label>
              </div>
            )}
        </section>
        {rule.steps.map((step, position) => {
          const change = (action: Action) =>
            patch({ steps: rule.steps.map((current, index) => index === position ? action : current) })
          const options = fieldsBefore[position]!.map((field) => fieldOption(field, rule.steps))
          const operation = step._tag === "operation" ? operationOf(step) : undefined
          const connection = step._tag === "connection"
            ? trigger?.app.connections.find((item) =>
              item.binding === step.binding && item.operation === step.operation
            )
            : undefined
          const properties = operation?.input.properties ?? connection?.input.properties
          const marks = operation ? operationMarks(operation) : []

          return (
            <div key={position} className="relative grid min-w-0 gap-3 rounded-xl border border-hairline p-4">
              <div className="flex items-center gap-2">
                <span className="absolute top-4 -left-[37px] grid size-6 place-items-center rounded-full bg-field text-xs tabular-nums text-fg-muted ring-4 ring-bg">
                  {position + 1}
                </span>
                <h3 className="mr-auto font-medium wrap-anywhere">
                  {operation
                    ? operation.title + " (" + operation.app.name + ")"
                    : step._tag === "generate"
                    ? "Generate with " + humanize(step.role)
                    : connection
                    ? humanize(connection.operation) + " (" + connection.slot + ")"
                    : step._tag === "operation" || step._tag === "connection"
                    ? "Operation no longer available"
                    : actions.find((action) => action[0] === step._tag)?.[1] ?? step._tag}
                </h3>
                {marks.map((mark) => (
                  <Badge key={mark} tone={mark === "Changes data" ? "neutral" : "paused"}>{mark}</Badge>
                ))}
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={"Remove step " + (position + 1)}
                  onClick={() => set(removeStep(rule, position))}
                >
                  <Trash2Icon />
                </Button>
              </div>
              {step._tag === "notify" && (
                <Input
                  aria-label="Notification title"
                  placeholder="Notification title"
                  maxLength={128}
                  value={step.title}
                  onChange={(event) => change({ ...step, title: event.target.value })}
                />
              )}
              {step._tag === "approval" && (
                <label className="grid gap-1.5 text-xs text-fg-muted">
                  Expires after (minutes)<Input
                    type="number"
                    value={String(step.minutes)}
                    onChange={(event) => change({ ...step, minutes: Number(event.target.value) })}
                  />
                </label>
              )}
              {step._tag === "wait" && (
                <label className="grid gap-1.5 text-xs text-fg-muted">
                  Wait (seconds)<Input
                    type="number"
                    value={String(step.seconds)}
                    onChange={(event) => change({ ...step, seconds: Number(event.target.value) })}
                  />
                </label>
              )}
              {(step._tag === "scan" || step._tag === "ocr") && (
                <>
                  <Choice
                    label="Collection"
                    options={(trigger?.app.collections ?? []).map((collection) => [collection, collection])}
                    value={step.collection}
                    select={(collection) => change({ ...step, collection })}
                  />
                  <label className="flex items-center gap-2 justify-self-start text-xs text-fg-muted">
                    <Switch
                      checked={step.consent}
                      onCheckedChange={(consent) => change({ ...step, consent: consent === true })}
                    />
                    Allow external processing
                  </label>
                </>
              )}
              {step._tag === "generate" && (
                <>
                  <Choice
                    label="Prompt field"
                    options={options}
                    value={step.field}
                    select={(field) => change({ ...step, field })}
                  />
                  <Choice
                    label="Processing"
                    options={[["private", "Local only"], ["confidential", "Allow approved external model"]]}
                    value={step.privacy}
                    select={(value) => change({ ...step, privacy: value === "private" ? "private" : "confidential" })}
                  />
                </>
              )}
              {"mapping" in step && (
                <div className="grid gap-3 @xl:grid-cols-2">
                  {Object.keys(properties && typeof properties === "object" ? properties : step.mapping).map((key) => (
                    <Choice
                      key={key}
                      label={humanize(key)}
                      options={options}
                      value={step.mapping[key] ?? ""}
                      select={(field) => change({ ...step, mapping: { ...step.mapping, [key]: field } })}
                    />
                  ))}
                </div>
              )}
            </div>
          )
        })}
        {rule.steps.length < 16 && (
          <Select<string>
            value=""
            onValueChange={(id) => {
              const selected = actions.find((action) => action[0] === id)
              if (selected) patch({ steps: [...rule.steps, { ...selected[2], id: nextStepId(rule.steps) }] })
            }}
          >
            <SelectTrigger aria-label="Add a step" className="w-fit gap-2 rounded-full text-xs">
              <PlusIcon size={14} />Add a step
            </SelectTrigger>
            <SelectContent className="min-w-[min(16rem,var(--available-width))]">
              {actions.map(([id, text, , marks]) => (
                <SelectItem key={id} value={id}>
                  <span className="grid">
                    {text}
                    {marks?.length ? <span className="text-xs text-fg-muted">{marks.join(". ")}</span> : null}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>
      <details className="group min-w-0 text-xs text-fg-muted">
        <summary className="focus-ring flex cursor-pointer list-none flex-wrap items-center gap-2 py-1">
          <ChevronRightIcon size={14} className="group-open:rotate-90" />
          <span className="mr-auto font-medium text-fg">Run limits</span>
          <span>{rule.daily} {rule.daily === 1 ? "run" : "runs"} per day</span>
          {usesModel && <span>{format.money(rule.maxCost)} per run</span>}
        </summary>
        <div className="mt-3 grid gap-3 @sm:grid-cols-2">
          <label className="grid gap-1.5">
            Daily run limit<Input
              min="1"
              max="10000"
              type="number"
              value={String(rule.daily)}
              onChange={(event) => patch({ daily: Number(event.target.value) })}
            />
          </label>
          {usesModel && (
            <label className="grid gap-1.5">
              AI limit per run (USD)<Input
                type="number"
                step="0.01"
                min="0"
                value={limit}
                onChange={(event) => {
                  setLimit(event.target.value)
                  patch({ maxCost: Math.round(Number(event.target.value) * 1000000) })
                }}
              />
            </label>
          )}
        </div>
      </details>
      {review && (
        <div role="status" className="grid gap-1 rounded-xl border border-hairline bg-panel/40 p-4 text-xs">
          {review.map((line) => <p key={line}>{line}</p>)}
        </div>
      )}
      {error && <p role="alert" className="text-danger-fg">{error}</p>}
      {discard && (
        <Confirm
          title="Change the trigger?"
          action="Change trigger"
          danger
          pending={false}
          onCancel={() => setDiscard(undefined)}
          onConfirm={() => {
            set(discard)
            setDiscard(undefined)
          }}
        >
          <p>
            The new event has other fields, so the rule's {rule.steps.length === 1 ? "step" : "steps"} will be removed.
          </p>
        </Confirm>
      )}
      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-hairline pt-4">
        <span
          role="status"
          className="mr-auto min-w-0 basis-full text-xs text-fg-muted empty:hidden @min-[640px]:basis-auto"
        >
          {guidance()}
        </span>
        <Button variant="ghost" disabled={busy} onClick={cancel}>Cancel</Button>
        <Button
          variant={current ? "secondary" : "primary"}
          disabled={!valid || busy}
          onClick={() => act({ _tag: "preview", definition: rule })}
        >
          Dry run
        </Button>
        <Button
          variant={current ? "primary" : "secondary"}
          disabled={!valid || busy || !current}
          onClick={() =>
            act({ _tag: "save", definition: rule, revision: initial?.revision ?? 0, ...initial && { id: initial.id } })}
        >
          Save automation
        </Button>
      </div>
    </div>
  )
}
