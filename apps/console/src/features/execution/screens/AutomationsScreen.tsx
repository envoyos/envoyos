/**
 * The owner's automations, what each last did, and ready examples when there are none.
 * @stability unstable
 * @since 0.0.1
 */
import type { Change, Inventory, Rule } from "@envoyos/protocol/Automation"
import { AppMark } from "@envoyos/react-host/AppLabel"
import { Button } from "@envoyos/ui/button"
import { Empty } from "@envoyos/ui/empty"
import { HistoryIcon, PlusIcon, ZapIcon } from "@envoyos/ui/icons"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { Switch } from "@envoyos/ui/switch"
import { type Cause, Exit } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { ApplicationPanel } from "../../../components/ApplicationPanel.tsx"
import { PageColumn, PageHeader } from "../../../components/PageHeader.tsx"
import { QueryState } from "../../../components/QueryState.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage, failureTag } from "../../../lib/failureMessage.ts"
import { automationsAtom, changeRule } from "../atoms/automations.ts"
import { AutomationRun } from "../components/AutomationRun.tsx"
import { AutomationsSkeleton } from "../components/AutomationsSkeleton.tsx"
import { type Checked, RuleEditor } from "../components/RuleEditor.tsx"
import { type RuleApps, ruleSentence, ruleTriggers, suggestedName } from "../model/ruleCatalog.ts"
import { newRule } from "../model/ruleDraft.ts"
import { ruleExamples } from "../model/ruleExamples.ts"

type Definition = typeof Inventory.Type.definitions[number]

// What the editor starts from: a saved rule, or a new or example rule with nothing saved behind it.
interface Editing {
  readonly draft: typeof Rule.Type
  readonly saved?: Definition
}

/**
 * Rules and their recent runs. A failed refresh keeps the last inventory, so an open editor keeps its draft.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AutomationsScreen() {
  return (
    <QueryState atom={automationsAtom} name="automations" pending={<AutomationsSkeleton />}>
      {(inventory) => <Automations inventory={inventory} />}
    </QueryState>
  )
}

// An `Invalid` answer to a rule names no form field, since the server checks the steps against the apps' grants.
function ruleFailure(cause: Cause.Cause<unknown>) {
  const result = AsyncResult.failure(cause)

  return failureTag(result) === "Invalid"
    ? "An app in this automation is missing a permission. Open the app to allow it, or choose another step."
    : failureMessage(result) ?? "Couldn’t reach EnvoyOS. Check your connection and try again."
}

// Each rule turns on and off through its own write, so its pending state and failure stay on its row.
function RuleRow({ apps, rule, edit }: { apps: RuleApps; rule: Definition; edit: () => void }) {
  const { notify } = useScreen()
  const write = useWrite(changeRule(rule.id))
  const { id, definition, revision, paused } = rule
  const failed = AsyncResult.isFailure(write.result) && !write.pending

  const toggle = () =>
    void write.submit({ _tag: "pause", id, revision, paused: !paused }).then((exit) => {
      if (Exit.isSuccess(exit)) notify(paused ? "Automation on" : "Automation off")
    })

  return (
    <li>
      <SettingsRow
        icon={<AppMark app={definition.source} />}
        title={<h3 className="min-w-0 wrap-anywhere">{definition.name}</h3>}
        hint={ruleSentence(apps, definition)}
      >
        <Button
          size="sm"
          variant="secondary"
          aria-label={"Edit " + definition.name}
          disabled={write.pending}
          onClick={edit}
        >
          Edit
        </Button>
        <Switch aria-label={definition.name} checked={!paused} disabled={write.pending} onCheckedChange={toggle} />
      </SettingsRow>
      {failed && (
        <p role="alert" className="px-4 pb-3 text-xs text-danger-fg">
          {failureMessage(write.result) ?? "Couldn’t change this automation. Check your connection and try again."}
        </p>
      )}
    </li>
  )
}

// With nothing saved yet, the page offers rules made from the installed apps. Each opens the editor filled in.
function Start({ apps, start }: { apps: RuleApps; start: (draft: typeof Rule.Type) => void }) {
  const { href } = useScreen()
  const examples = ruleExamples(apps)

  if (!examples.length) {
    return (
      <Empty
        icon={<ZapIcon />}
        title="No automations yet"
        description="Add an app that reports events, such as Drive, then choose what happens next."
        actions={<Button variant="secondary" render={<a href={href("applications")}>View applications</a>} />}
      />
    )
  }

  return (
    <div className="mx-auto grid w-full max-w-[720px] gap-6">
      <Empty
        icon={<ZapIcon />}
        title="No automations yet"
        description="When something happens in one app, an automation does the next thing for you."
      />
      <SettingsList title="Start with an example">
        {examples.map((draft) => {
          const name = suggestedName(apps, draft)

          return (
            <SettingsRow key={name} icon={<AppMark app={draft.source} />} title={name}>
              <Button size="sm" variant="secondary" aria-label={"Use " + name} onClick={() => start(draft)}>Use</Button>
            </SettingsRow>
          )
        })}
      </SettingsList>
    </div>
  )
}

function Automations({ inventory }: { inventory: typeof Inventory.Type }) {
  const { notify, href } = useScreen()
  const write = useWrite(changeRule("editor"))
  const [editing, edit] = useState<Editing>()
  const [error, setError] = useState("")
  const [checked, check] = useState<Checked>()

  const open = (next: Editing | undefined) => {
    setError("")
    check(undefined)
    edit(next)
  }

  const act = (row: Extract<typeof Change.Type, { _tag: "save" | "preview" }>) => {
    setError("")

    return write.submit(row).then((exit) => {
      if (Exit.isFailure(exit)) {
        setError(ruleFailure(exit.cause))
        return
      }
      if (row._tag === "preview") {
        if ("recipients" in exit.value) check({ rule: row.definition, preview: exit.value })
        return
      }

      open(undefined)
      notify("Automation saved")
    })
  }

  const { apps, definitions, recent } = inventory

  if (editing) {
    return (
      <PageColumn kind="form" className="grid gap-4 pb-16">
        <PageHeader title={editing.saved ? "Edit automation" : "New automation"} />
        <RuleEditor
          apps={apps}
          draft={editing.draft}
          saved={editing.saved}
          cancel={() => open(undefined)}
          checked={checked}
          act={(row) => void act(row)}
          error={error}
          busy={write.pending}
        />
      </PageColumn>
    )
  }

  const first = ruleTriggers(apps)[0]
  const runs = [...recent].sort((a, b) => Number(b.state === "approval") - Number(a.state === "approval"))

  return (
    <PageColumn kind="panels" className="grid gap-6 pb-16">
      {first && (
        <PageHeader
          actions={
            <Button onClick={() => open({ draft: newRule(first) })}>
              <PlusIcon />New automation
            </Button>
          }
        />
      )}
      {definitions.length ?
        (
          <SettingsList aria-label="Automations">
            <ul className="divide-y divide-divider">
              {definitions.map((rule) => (
                <RuleRow
                  key={rule.id}
                  apps={apps}
                  rule={rule}
                  edit={() => open({ draft: rule.definition, saved: rule })}
                />
              ))}
            </ul>
          </SettingsList>
        ) :
        <Start apps={apps} start={(draft) => open({ draft })} />}
      {(definitions.length > 0 || runs.length > 0) && (
        <ApplicationPanel icon={HistoryIcon} title="Recent runs">
          {!runs.length && (
            <p className="px-4 py-3 text-[13px] text-fg-muted">Nothing has run yet. Runs show here as events arrive.</p>
          )}
          <ul className="divide-y divide-divider">
            {runs.map((run) => (
              <AutomationRun
                key={run.id}
                run={run}
                rule={definitions.find((rule) => rule.id === run.rule)}
                trace={run.trace ? href("traces", run.trace) : undefined}
              />
            ))}
          </ul>
        </ApplicationPanel>
      )}
    </PageColumn>
  )
}
