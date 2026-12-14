import { type Change, type Inventory, Rule, type Step } from "@envoyos/protocol/Automation"
import { Button } from "@envoyos/ui/button"
import { Trash2Icon } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger } from "@envoyos/ui/select"
import { Schema } from "effect"
import { useState } from "react"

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
    <label className="grid min-w-0 gap-1.5 text-xs text-fg-muted">
      {label}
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
    </label>
  )
}

/** @internal */
export function RuleEditor(
  { apps, initial, cancel, checked, act, busy }: {
    apps: Catalog["apps"]
    initial: Catalog["definitions"][number] | undefined
    cancel: () => void
    checked: typeof Rule.Type | undefined
    act: (input: typeof Change.Type) => void
    busy: boolean
  }
) {
  const triggers = apps.flatMap((a) => a.events.map((event) => ({ ...event, app: a })))
  const [rule, set] = useState<typeof Rule.Type>(() =>
    initial?.definition ??
      {
        name: "",
        source: triggers[0]?.app.id ?? "",
        topic: triggers[0]?.name ?? "",
        version: triggers[0]?.version ?? 1,
        daily: 25,
        maxCost: 0,
        steps: [{ _tag: "notify", title: "" }]
      }
  )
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
    actions.push([job.app.id + job.name, job.app.name + " · " + job.name, {
      _tag: "job",
      app: job.app.id,
      job: job.name,
      version: job.version,
      mapping: {}
    }])
  }
  for (const role of trigger?.app.roles ?? []) {
    actions.push(["model." + role, "Generate · " + role, { _tag: "generate", role, privacy: "private", field: "" }])
  }
  for (const c of trigger?.app.connections ?? []) {
    actions.push([c.binding + "." + c.operation, c.slot + " · " + c.operation, {
      _tag: "connection",
      binding: c.binding,
      revision: c.revision,
      operation: c.operation,
      mapping: {}
    }])
  }
  const patch = (value: Partial<typeof Rule.Type>) => set({ ...rule, ...value })
  const valid = trigger && Schema.is(Rule)(rule)
  return (
    <div className="grid gap-4">
      <div className="grid gap-3 rounded-xl border border-hairline p-4 @xl:grid-cols-2">
        <label className="grid gap-1.5 text-xs text-fg-muted">
          Name<Input
            value={rule.name}
            placeholder="Import scanned documents"
            onChange={(e) => patch({ name: e.target.value })}
          />
        </label>
        <Choice
          label="When"
          value={rule.source + rule.topic}
          options={triggers.map((t) => [t.app.id + t.name, t.app.name + " · " + t.name])}
          select={(id) => {
            const next = triggers.find((t) => t.app.id + t.name === id)
            if (next) {
              set({
                source: next.app.id,
                topic: next.name,
                version: next.version,
                name: rule.name,
                daily: rule.daily,
                maxCost: rule.maxCost,
                steps: []
              })
            }
          }}
        />
        <Choice
          label="Only when"
          options={[
            ["any", "All events"],
            ...fields.map((
              f
            ): [string, string] => [f, f.replace(/^(\d+)\./, (_, index) => "Step " + (Number(index) + 1) + " · ")])
          ]}
          value={rule.filter?.field ?? "any"}
          select={(field) => {
            const { filter, ...rest } = rule
            set(field === "any" ? rest : { ...rest, filter: { field, equals: filter?.equals ?? "" } })
          }}
        />
        {rule.filter && (
          <label className="grid gap-1.5 text-xs text-fg-muted">
            Equals<Input
              value={rule.filter.equals}
              onChange={(e) => patch({ filter: { field: rule.filter!.field, equals: e.target.value } })}
            />
          </label>
        )}
      </div>
      {rule.steps.map((step, i) => {
        const change = (action: Action) => patch({ steps: rule.steps.map((s, n) => n === i ? action : s) })
        const options = fields.map((
          f
        ): [string, string] => [f, f.replace(/^(\d+)\./, (_, index) => "Step " + (Number(index) + 1) + " · ")])
        const job = step._tag === "job" ? jobs.find((j) => j.app.id === step.app && j.name === step.job) : undefined
        const connection = step._tag === "connection"
          ? trigger?.app.connections.find((c) => c.binding === step.binding && c.operation === step.operation)
          : undefined
        const properties = job?.input.properties ?? connection?.input.properties
        const output = job?.output.properties
        if (output && typeof output === "object") fields.push(...Object.keys(output).map((k) => i + "." + k))
        if (step._tag === "ocr" || step._tag === "generate") fields.push(i + ".text")
        return (
          <div key={i} className="grid gap-3 rounded-xl border border-hairline p-4">
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-field px-2 py-1 text-xs text-fg-muted">{i + 1}</span>
              <h3 className="mr-auto font-medium">
                {job
                  ? job.app.name + " · " + job.name
                  : step._tag === "generate"
                  ? "Generate · " + step.role
                  : connection
                  ? connection.slot + " · " + connection.operation
                  : actions.find((a) => a[0] === step._tag)?.[1] ?? step._tag}
              </h3>
              <Button
                variant="ghost"
                size="icon"
                aria-label={"Remove step " + (i + 1)}
                onClick={() => patch({ steps: rule.steps.filter((_, n) => n !== i) })}
              >
                <Trash2Icon />
              </Button>
            </div>
            {step._tag === "notify" && (
              <Input
                aria-label="Notification title"
                placeholder="Notification title"
                value={step.title}
                onChange={(e) => change({ ...step, title: e.target.value })}
              />
            )}
            {step._tag === "approval" && (
              <label className="grid gap-1.5 text-xs text-fg-muted">
                Expires after, minutes<Input
                  type="number"
                  value={String(step.minutes)}
                  onChange={(e) => change({ ...step, minutes: Number(e.target.value) })}
                />
              </label>
            )}
            {step._tag === "wait" && (
              <label className="grid gap-1.5 text-xs text-fg-muted">
                Wait, seconds<Input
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
                    label={key}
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
      <Choice
        label="Add a step"
        value=""
        options={actions.map(([id, text]) => [id, text])}
        select={(id) => {
          const selected = actions.find((a) => a[0] === id)
          if (selected) patch({ steps: [...rule.steps, selected[2]] })
        }}
      />
      <div className="grid grid-cols-2 gap-4 text-xs text-fg-muted">
        <label className="grid gap-1.5">
          Daily run limit<Input
            type="number"
            value={String(rule.daily)}
            onChange={(e) => patch({ daily: Number(e.target.value) })}
          />
        </label>
        <label className="grid gap-1.5">
          AI limit per run, USD<Input
            type="number"
            step="0.01"
            min="0"
            defaultValue={String(rule.maxCost / 1000000)}
            onChange={(e) => patch({ maxCost: Math.round(Number(e.target.value) * 1000000) })}
          />
        </label>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2">
        {checked === rule && (
          <span className="mr-auto text-xs text-fg-muted">
            Validated {rule.steps.length} steps for {Array.from(
              new Set([
                trigger?.app.name,
                ...rule.steps.flatMap((s) => s._tag === "job" ? apps.find((a) => a.id === s.app)?.name ?? [] : [])
              ])
            ).join(", ")}. No actions sent.
          </span>
        )}
        <Button variant="ghost" onClick={cancel}>Cancel</Button>
        <Button disabled={!valid || busy} onClick={() => act({ _tag: "preview", definition: rule })}>Dry run</Button>
        <Button
          variant="primary"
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
