/**
 * Review a rule and its recorded decisions without exposing event payloads.
 * @stability unstable
 * @since 0.0.1
 */
import { type Change, Inventory, type Rule } from "@envoyos/protocol/Automation"
import { useMutation, useQuery } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import { HistoryIcon, PauseIcon, PlayIcon, PlusIcon, RefreshCwIcon, Workflow } from "@envoyos/ui/icons"
import { Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { ApplicationPanel } from "../../../components/ApplicationPanel.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { AutomationRun } from "../components/AutomationRun.tsx"
import { AutomationsSkeleton } from "../components/AutomationsSkeleton.tsx"
import { RuleEditor } from "../components/RuleEditor.tsx"

/** @internal */
export function AutomationsScreen() {
  const { view, operator, notify, href } = useScreen()
  const { result, refresh } = useQuery(operator.list({ ...view, id: "", before: "" }))
  const { result: mutation, submitExit } = useMutation(operator.command("changeRule"))
  const [editor, edit] = useState<typeof Inventory.Type.definitions[number] | "new">()
  const [error, setError] = useState("")
  const [checked, check] = useState<typeof Rule.Type>()
  // A failed refresh keeps the last inventory, so an open editor keeps its draft. The shell reports the failure.
  const inventory = Option.flatMap(
    AsyncResult.value(result),
    (rows) => Schema.decodeUnknownOption(Inventory)(rows[0])
  )

  if (result._tag === "Initial") return <AutomationsSkeleton />
  if (Option.isNone(inventory)) {
    return (
      <div className="flex flex-wrap items-center gap-3 p-3 @min-[720px]:p-[22px]" role="alert">
        Couldn’t load automations.
        <Button onClick={refresh}>Retry</Button>
      </div>
    )
  }

  const { apps, definitions, recent } = inventory.value
  const hasEvents = apps.some((app) => app.events.length > 0)
  const act = (row: typeof Change.Type) => {
    setError("")
    void submitExit({ row, key: crypto.randomUUID(), value: "" }).then((exit) => {
      if (exit._tag === "Failure") {
        setError(
          row._tag === "save" || row._tag === "preview"
            ? "Check each step’s fields and app permissions, then try again."
            : "Couldn’t update this automation. Refresh the list and try again."
        )
        return
      }
      if (row._tag === "preview") {
        check(row.definition)
        return
      }
      edit(undefined)
      check(undefined)
      refresh()
      notify(row._tag === "save" ? "Automation saved" : "Automation updated")
    })
  }

  if (editor) {
    return (
      <div className="mx-auto grid w-full max-w-[720px] gap-4 p-3 @min-[720px]:p-[22px]">
        <h2 className="text-[15px] font-semibold">{editor === "new" ? "New automation" : "Edit automation"}</h2>
        <RuleEditor
          apps={apps}
          initial={editor === "new" ? undefined : editor}
          cancel={() => {
            edit(undefined)
            check(undefined)
            setError("")
          }}
          checked={checked}
          act={act}
          error={error}
          busy={mutation.waiting}
        />
      </div>
    )
  }

  const runs = [...recent].sort((a, b) => Number(b.state === "approval") - Number(a.state === "approval"))
  return (
    <div className="mx-auto grid w-full min-w-0 max-w-5xl gap-4 p-3 @min-[720px]:p-[22px]">
      {error && <p role="alert" className="text-danger-fg">{error}</p>}
      <ApplicationPanel
        icon={Workflow}
        title="Rules"
        action={
          <Button
            disabled={!hasEvents || mutation.waiting}
            onClick={() => {
              setError("")
              edit("new")
            }}
          >
            <PlusIcon />New automation
          </Button>
        }
      >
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
                    disabled={mutation.waiting}
                    onClick={() => act({ _tag: "pause", id, revision, paused: !paused })}
                  >
                    {paused ? <PlayIcon /> : <PauseIcon />}
                    {paused ? "Resume" : "Pause"}
                  </Button>
                  <Button
                    variant="secondary"
                    disabled={mutation.waiting}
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
            action={
              <Button variant="ghost" size="sm" onClick={refresh} disabled={result.waiting}>
                <RefreshCwIcon />Refresh
              </Button>
            }
          >
            {!runs.length && <p className="p-4 text-fg-muted">No runs yet</p>}
            <ul className="divide-y divide-hairline">
              {runs.map((run) => (
                <AutomationRun
                  key={run.id}
                  run={run}
                  rule={definitions.find((r) => r.id === run.rule)}
                  busy={mutation.waiting}
                  act={act}
                  trace={href("traces", run.trace)}
                />
              ))}
            </ul>
          </ApplicationPanel>
        ) :
        null}
    </div>
  )
}
