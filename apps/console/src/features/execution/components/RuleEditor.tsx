import { type Change, type Inventory, Rule, type Step } from "@envoyos/protocol/Automation"
import { Button } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { ChevronRightIcon, PlusIcon, Trash2Icon, ZapIcon } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger } from "@envoyos/ui/select"
import { useForm, useStore } from "@tanstack/react-form"
import { Schema } from "effect"

import { humanize } from "../../../lib/humanize.ts"
import { catalogOptionId, removeStep } from "../model/ruleSteps.ts"
import { triggerName } from "../model/triggerName.ts"

// A version is named only when the catalog offers more than one of the same event or job.
function versionLabel(label: string, versions: number, version: number) {
  return versions > 1 ? label + " version " + version : label
}

function fieldOption(field: string): [string, string] {
  const step = /^(\d+)\.(.+)$/.exec(field)
  return [field, step ? "Step " + (Number(step[1]) + 1) + " (" + humanize(step[2]) + ")" : humanize(field)]
}

type Catalog = typeof Inventory.Type
type Action = typeof Step.Type

function Choice(
  { label, value, options, select }: {
    label: string
    value: string
    options: ReadonlyArray<[string, string]>
    select: (value: string) => void
  }
) {
  return (
    <div className="grid min-w-0 gap-1.5 text-xs text-fg-muted">
      <span>{label}</span>
      <Select<string>
        value={value}
        onValueChange={(v) => {
          if (v !== null) select(v)
        }}
      >
        <SelectTrigger aria-label={label} className="h-8 w-full text-fg">
          <span className="truncate">{options.find(([id]) => id === value)?.[1] ?? "Choose…"}</span>
        </SelectTrigger>
        <SelectContent>
          {options.map(([id, text]) => <SelectItem key={id} value={id}>{text}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  )
}

// One field holds the whole rule, so each step edit replaces it and the schema checks the result.
const RuleForm = Schema.toStandardSchemaV1(Schema.toType(Schema.Struct({ rule: Rule })))

/**
 * Edit a rule, dry-run it and save it. Save stays disabled until a dry run checked the current draft.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RuleEditor(
  { apps, initial, cancel, checked, act, error, busy }: {
    apps: Catalog["apps"]
    initial: Catalog["definitions"][number] | undefined
    cancel: () => void
    checked: typeof Rule.Type | undefined
    act: (input: typeof Change.Type) => void
    error: string
    busy: boolean
  }
) {
  const triggers = apps.flatMap((a) => a.events.map((event) => ({ ...event, app: a })))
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
  const format = useFormat()
  const ruleValid = useStore(form.store, (state) => state.isValid)
  const set = (next: typeof Rule.Type) => form.setFieldValue("rule", next)
  const usesModel = rule.steps.some((step) => step._tag === "generate")
  const trigger = triggers.find((t) => t.app.id === rule.source && t.name === rule.topic && t.version === rule.version)
  const fields = ["id", "revision", ...trigger?.fields.map((f) => "event." + f) ?? []]
  const jobs = apps.flatMap((a) => a.jobs.map((job) => ({ ...job, app: a })))
  const actions: Array<[string, string, Action]> = [
    ["notify", "Notify owner", { _tag: "notify", title: "" }],
    ["approval", "Request approval", { _tag: "approval", minutes: 30 }],
    ["wait", "Wait", { _tag: "wait", seconds: 60 }]
  ]
  if (trigger?.name === "storage.object.created" && trigger.app.grants.includes("storage.processing.run")) {
    for (const kind of ["scan", "ocr"] as const) {
      actions.push([kind, kind === "scan" ? "Scan file" : "Extract text", {
        _tag: kind,
        collection: trigger.app.collections[0] ?? "",
        consent: false
      }])
    }
  }
  for (const job of jobs) {
    const versions = jobs.filter((other) => other.app.id === job.app.id && other.name === job.name).length

    actions.push([
      catalogOptionId(job.app.id, job.name, job.version),
      versionLabel(humanize(job.name) + " (" + job.app.name + ")", versions, job.version),
      {
        _tag: "job",
        app: job.app.id,
        job: job.name,
        version: job.version,
        mapping: {}
      }
    ])
  }
  for (const role of trigger?.app.roles ?? []) {
    actions.push(["model." + role, "Generate with " + humanize(role), {
      _tag: "generate",
      role,
      privacy: "private",
      field: ""
    }])
  }
  for (const c of trigger?.app.connections ?? []) {
    actions.push([c.binding + "." + c.operation, humanize(c.operation) + " (" + c.slot + ")", {
      _tag: "connection",
      binding: c.binding,
      revision: c.revision,
      operation: c.operation,
      mapping: {}
    }])
  }
  const patch = (value: Partial<typeof Rule.Type>) => set({ ...rule, ...value })
  const valid = trigger && ruleValid
  const guidance = () => {
    if (checked === rule) {
      return "Validated " + rule.steps.length + (rule.steps.length === 1 ? " step." : " steps.") + " No actions sent."
    }
    if (!trigger) return "Choose an available trigger."
    if (!rule.steps.length) return ""
    if (!rule.name) return "Enter a name."
    if (rule.filter && !rule.filter.equals) return "Enter a value for the condition."
    if (!valid) return "Check the fields and run limits."
    return "Select Dry run to check the rule."
  }
  return (
    <div className="grid min-w-0 gap-5">
      <label className="grid gap-1.5 text-xs text-fg-muted">
        Name<Input
          value={rule.name}
          placeholder="Import scanned documents"
          maxLength={128}
          onChange={(e) => patch({ name: e.target.value })}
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
            options={triggers.map((t) => [
              catalogOptionId(t.app.id, t.name, t.version),
              versionLabel(
                triggerName(t.name, t.app.name),
                triggers.filter((other) => other.app.id === t.app.id && other.name === t.name).length,
                t.version
              )
            ])}
            select={(id) => {
              const next = triggers.find((t) => catalogOptionId(t.app.id, t.name, t.version) === id)
              if (!next || next === trigger) return

              // Another version of the same event keeps the steps and the condition the owner built.
              if (next.app.id === rule.source && next.name === rule.topic) {
                patch({ version: next.version })
                return
              }

              set({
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
          {!rule.filter ?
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
                    ...fields.map(fieldOption)
                  ]}
                  value={rule.filter?.field ?? "any"}
                  select={(field) => {
                    const { filter, ...rest } = rule
                    set(field === "any" ? rest : { ...rest, filter: { field, equals: filter?.equals ?? "" } })
                  }}
                />
                <label className="grid min-w-0 gap-1.5 text-xs text-fg-muted">
                  Equals<Input
                    value={rule.filter.equals}
                    onChange={(e) => patch({ filter: { field: rule.filter!.field, equals: e.target.value } })}
                  />
                </label>
              </div>
            )}
        </section>
        {rule.steps.map((step, i) => {
          const change = (action: Action) => patch({ steps: rule.steps.map((s, n) => n === i ? action : s) })
          const options = fields.map(fieldOption)
          const job = step._tag === "job" ? jobs.find((j) => j.app.id === step.app && j.name === step.job) : undefined
          const connection = step._tag === "connection"
            ? trigger?.app.connections.find((c) => c.binding === step.binding && c.operation === step.operation)
            : undefined
          const properties = job?.input.properties ?? connection?.input.properties
          const output = job?.output.properties
          if (output && typeof output === "object") fields.push(...Object.keys(output).map((k) => i + "." + k))
          if (step._tag === "ocr" || step._tag === "generate") fields.push(i + ".text")
          return (
            <div key={i} className="relative grid min-w-0 gap-3 rounded-xl border border-hairline p-4">
              <div className="flex items-center gap-2">
                <span className="absolute top-4 -left-[37px] grid size-6 place-items-center rounded-full bg-field text-xs tabular-nums text-fg-muted ring-4 ring-bg">
                  {i + 1}
                </span>
                <h3 className="mr-auto font-medium wrap-anywhere">
                  {job
                    ? humanize(job.name) + " (" + job.app.name + ")"
                    : step._tag === "generate"
                    ? "Generate with " + humanize(step.role)
                    : connection
                    ? humanize(connection.operation) + " (" + connection.slot + ")"
                    : actions.find((a) => a[0] === step._tag)?.[1] ?? step._tag}
                </h3>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={"Remove step " + (i + 1)}
                  onClick={() => set(removeStep(rule, i))}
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
                  onChange={(e) => change({ ...step, title: e.target.value })}
                />
              )}
              {step._tag === "approval" && (
                <label className="grid gap-1.5 text-xs text-fg-muted">
                  Expires after (minutes)<Input
                    type="number"
                    value={String(step.minutes)}
                    onChange={(e) => change({ ...step, minutes: Number(e.target.value) })}
                  />
                </label>
              )}
              {step._tag === "wait" && (
                <label className="grid gap-1.5 text-xs text-fg-muted">
                  Wait (seconds)<Input
                    type="number"
                    value={String(step.seconds)}
                    onChange={(e) => change({ ...step, seconds: Number(e.target.value) })}
                  />
                </label>
              )}
              {(step._tag === "scan" || step._tag === "ocr") && (
                <>
                  <Choice
                    label="Collection"
                    options={(trigger?.app.collections ?? []).map((c) => [c, c])}
                    value={step.collection}
                    select={(collection) => change({ ...step, collection })}
                  />
                  <Button
                    variant="outline"
                    className="justify-self-start"
                    aria-pressed={step.consent}
                    onClick={() => change({ ...step, consent: !step.consent })}
                  >
                    {step.consent ? "External processing allowed" : "Local processing only"}
                  </Button>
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
                    select={(v) => change({ ...step, privacy: v === "private" ? "private" : "confidential" })}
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
              const selected = actions.find((a) => a[0] === id)
              if (selected) patch({ steps: [...rule.steps, selected[2]] })
            }}
          >
            <SelectTrigger aria-label="Add a step" className="w-fit gap-2 rounded-full text-xs">
              <PlusIcon size={14} />Add a step
            </SelectTrigger>
            <SelectContent className="min-w-[min(16rem,var(--available-width))]">
              {actions.map(([id, text]) => <SelectItem key={id} value={id}>{text}</SelectItem>)}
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
              onChange={(e) => patch({ daily: Number(e.target.value) })}
            />
          </label>
          {usesModel && (
            <label className="grid gap-1.5">
              AI limit per run (USD)<Input
                type="number"
                step="0.01"
                min="0"
                defaultValue={String(rule.maxCost / 1000000)}
                onChange={(e) => patch({ maxCost: Math.round(Number(e.target.value) * 1000000) })}
              />
            </label>
          )}
        </div>
      </details>
      {error && <p role="alert" className="text-danger-fg">{error}</p>}
      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-hairline pt-4">
        <span
          role="status"
          className="mr-auto min-w-0 basis-full text-xs text-fg-muted empty:hidden @min-[640px]:basis-auto"
        >
          {guidance()}
        </span>
        <Button variant="ghost" disabled={busy} onClick={cancel}>Cancel</Button>
        <Button
          variant={checked === rule ? "secondary" : "primary"}
          disabled={!valid || busy}
          onClick={() => act({ _tag: "preview", definition: rule })}
        >
          Dry run
        </Button>
        <Button
          variant={checked === rule ? "primary" : "secondary"}
          disabled={!valid || busy || checked !== rule}
          onClick={() =>
            act({ _tag: "save", definition: rule, revision: initial?.revision ?? 0, ...initial && { id: initial.id } })}
        >
          Save automation
        </Button>
      </div>
    </div>
  )
}
