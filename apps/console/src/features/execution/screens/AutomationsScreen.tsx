/**
 * Review a rule and its recorded decisions without exposing event payloads.
 * @stability unstable
 * @since 0.0.1
 */
import type { Change, Inventory } from "@envoyos/protocol/Automation"
import { Button } from "@envoyos/ui/button"
import { Empty } from "@envoyos/ui/empty"
import { HistoryIcon, PauseIcon, PlayIcon, PlusIcon, Workflow } from "@envoyos/ui/icons"
import { type Cause, Exit } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { ApplicationPanel } from "../../../components/ApplicationPanel.tsx"
import { PageColumn, PageHeader } from "../../../components/PageHeader.tsx"
import { QueryState } from "../../../components/QueryState.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage, failureTag } from "../../../lib/failureMessage.ts"
import { automationsAtom, changeRule } from "../atoms/automations.ts"
import { AutomationRun } from "../components/AutomationRun.tsx"
import { AutomationsSkeleton } from "../components/AutomationsSkeleton.tsx"
import { type Checked, RuleEditor } from "../components/RuleEditor.tsx"

type Definition = typeof Inventory.Type.definitions[number]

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
    ? "Check each step’s fields and app permissions, then try again."
    : failureMessage(result) ?? "Couldn’t reach EnvoyOS. Check your connection and try again."
}

// Each rule pauses through its own write, so its pending state and failure stay on its row.
function RuleRow({ rule, edit }: { rule: Definition; edit: () => void }) {
  const { notify } = useScreen()
  const write = useWrite(changeRule(rule.id))
  const { id, definition, revision, paused } = rule
  const failed = AsyncResult.isFailure(write.result) && !write.pending

  const pause = () =>
    void write.submit({ _tag: "pause", id, revision, paused: !paused }).then((exit) => {
      if (Exit.isSuccess(exit)) notify(paused ? "Automation resumed" : "Automation paused")
    })

  return (
    <li className="grid gap-2 px-4 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto flex min-w-0 flex-wrap items-center gap-2">
          <h4 className="font-medium wrap-anywhere">{definition.name}</h4>
          <StatusValue name={paused ? "Paused" : "Active"} />
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" loading={write.pending} onClick={pause}>
            {paused ? <PlayIcon /> : <PauseIcon />}
            {paused ? "Resume" : "Pause"}
          </Button>
          <Button variant="secondary" disabled={write.pending} onClick={edit}>Edit rule</Button>
        </div>
      </div>
      {failed && (
        <p role="alert" className="text-xs text-danger-fg">
          {failureMessage(write.result) ?? "Couldn’t update this automation. Check your connection and try again."}
        </p>
      )}
    </li>
  )
}

function Automations({ inventory }: { inventory: typeof Inventory.Type }) {
  const { notify, href } = useScreen()
  const write = useWrite(changeRule("editor"))
  const [editor, edit] = useState<Definition | "new">()
  const [error, setError] = useState("")
  const [checked, check] = useState<Checked>()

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

      edit(undefined)
      check(undefined)
      notify("Automation saved")
    })
  }

  if (editor) {
    return (
      <PageColumn kind="form" className="grid gap-4 pb-16">
        <PageHeader title={editor === "new" ? "New automation" : "Edit automation"} />
        <RuleEditor
          apps={inventory.apps}
          initial={editor === "new" ? undefined : editor}
          cancel={() => {
            edit(undefined)
            check(undefined)
            setError("")
          }}
          checked={checked}
          act={(row) => void act(row)}
          error={error}
          busy={write.pending}
        />
      </PageColumn>
    )
  }

  const { apps, definitions, recent } = inventory
  const hasEvents = apps.some((app) => app.events.length > 0)
  const runs = [...recent].sort((a, b) => Number(b.state === "approval") - Number(a.state === "approval"))
  const create = () => {
    setError("")
    edit("new")
  }

  return (
    <PageColumn kind="panels" className="grid gap-4 pb-16">
      <PageHeader
        actions={
          <Button disabled={!hasEvents} onClick={create}>
            <PlusIcon />New automation
          </Button>
        }
      />
      <ApplicationPanel icon={Workflow} title="Rules">
        {!definitions.length && (
          <p className="p-6 text-center text-fg-muted">
            {hasEvents ?
              "No automations yet" :
              (
                <a href={href("applications")} className="focus-ring text-accent-700 hover:underline">
                  Allow an app to publish events
                </a>
              )}
          </p>
        )}
        <ul className="divide-y divide-hairline">
          {definitions.map((rule) => (
            <RuleRow
              key={rule.id}
              rule={rule}
              edit={() => {
                setError("")
                edit(rule)
              }}
            />
          ))}
        </ul>
      </ApplicationPanel>
      {!!definitions.length || !!runs.length ?
        (
          <ApplicationPanel icon={HistoryIcon} title="Recent runs">
            {!runs.length && (
              <Empty
                icon={<HistoryIcon />}
                title="No automation runs yet"
                description="Runs appear when an event matches one of your rules."
                actions={hasEvents && (
                  <Button variant="secondary" onClick={create}>
                    <PlusIcon />New automation
                  </Button>
                )}
              />
            )}
            <ul className="divide-y divide-hairline">
              {runs.map((run) => (
                <AutomationRun
                  key={run.id}
                  run={run}
                  rule={definitions.find((r) => r.id === run.rule)}
                  trace={run.trace ? href("traces", run.trace) : undefined}
                />
              ))}
            </ul>
          </ApplicationPanel>
        ) :
        null}
    </PageColumn>
  )
}
