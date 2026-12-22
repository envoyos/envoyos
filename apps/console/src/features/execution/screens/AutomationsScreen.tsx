/**
 * Review a rule and its recorded decisions without exposing event payloads.
 * @stability unstable
 * @since 0.0.1
 */
import type { Change, Inventory, Rule } from "@envoyos/protocol/Automation"
import { Button } from "@envoyos/ui/button"
import { Empty } from "@envoyos/ui/empty"
import { HistoryIcon, PauseIcon, PlayIcon, PlusIcon, Workflow } from "@envoyos/ui/icons"
import { Exit } from "effect"
import { useState } from "react"

import { ApplicationPanel } from "../../../components/ApplicationPanel.tsx"
import { PageColumn, PageHeader } from "../../../components/PageHeader.tsx"
import { QueryState } from "../../../components/QueryState.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { automationsAtom, changeRule } from "../atoms/automations.ts"
import { AutomationRun } from "../components/AutomationRun.tsx"
import { AutomationsSkeleton } from "../components/AutomationsSkeleton.tsx"
import { RuleEditor } from "../components/RuleEditor.tsx"
import { automationActions } from "../model/automationActions.ts"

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

function Automations({ inventory }: { inventory: typeof Inventory.Type }) {
  const { notify, href } = useScreen()
  const mutation = useWrite(changeRule)
  const [editor, edit] = useState<typeof Inventory.Type.definitions[number] | "new">()
  const [error, setError] = useState("")
  const [checked, check] = useState<typeof Rule.Type>()

  const act = (row: typeof Change.Type) => {
    setError("")
    return mutation.submit(row).then((exit) => {
      if (!Exit.isSuccess(exit)) {
        setError(
          row._tag === "save" || row._tag === "preview"
            ? "Check each step’s fields and app permissions, then try again."
            : "Couldn’t update this automation. Refresh the list and try again."
        )

        return exit
      }
      if (row._tag === "preview") {
        check(row.definition)
        return exit
      }
      edit(undefined)
      check(undefined)
      notify(
        row._tag === "save"
          ? "Automation saved"
          : row._tag === "replay"
          ? automationActions.replay.receipt
          : row._tag === "pause"
          ? row.paused ? "Automation paused" : "Automation resumed"
          : "Automation updated"
      )

      return exit
    })
  }
  const busy = mutation.pending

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
          busy={busy}
        />
      </PageColumn>
    )
  }

  const { apps, definitions, recent } = inventory
  const hasEvents = apps.some((app) => app.events.length > 0)
  const runs = [...recent].sort((a, b) => Number(b.state === "approval") - Number(a.state === "approval"))

  return (
    <PageColumn kind="panels" className="grid gap-4 pb-16">
      <PageHeader
        actions={
          <Button
            disabled={!hasEvents || busy}
            onClick={() => {
              setError("")
              edit("new")
            }}
          >
            <PlusIcon />New automation
          </Button>
        }
      />
      {error && <p role="alert" className="text-danger-fg">{error}</p>}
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
          {definitions.map((rule) => {
            const { id, definition, revision, paused } = rule
            return (
              <li key={id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="mr-auto flex min-w-0 flex-wrap items-center gap-2">
                  <h4 className="font-medium wrap-anywhere">{definition.name}</h4>
                  <StatusValue name={paused ? "Paused" : "Active"} />
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="ghost"
                    disabled={busy}
                    onClick={() => void act({ _tag: "pause", id, revision, paused: !paused })}
                  >
                    {paused ? <PlayIcon /> : <PauseIcon />}
                    {paused ? "Resume" : "Pause"}
                  </Button>
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => {
                      setError("")
                      edit(rule)
                    }}
                  >
                    Edit rule
                  </Button>
                </div>
              </li>
            )
          })}
        </ul>
      </ApplicationPanel>
      {!!definitions.length || !!runs.length ?
        (
          <ApplicationPanel
            icon={HistoryIcon}
            title="Recent runs"
          >
            {!runs.length && (
              <Empty
                icon={<HistoryIcon />}
                title="No automation runs yet"
                description="Runs appear when an event matches one of your rules."
                actions={hasEvents && (
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => {
                      setError("")
                      edit("new")
                    }}
                  >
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
                  busy={busy}
                  act={act}
                  trace={href("traces", run.trace)}
                />
              ))}
            </ul>
          </ApplicationPanel>
        ) :
        null}
    </PageColumn>
  )
}
