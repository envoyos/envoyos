/**
 * Review a rule and its recorded decisions without exposing event payloads.
 * @stability unstable
 * @since 0.0.1
 */
import { type Change, Inventory, type Rule } from "@envoyos/protocol/Automation"
import { useMutation, useQuery } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import {
  ArrowRightIcon,
  ClockIcon,
  FileTextIcon,
  MailIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  ShieldCheckIcon,
  SparklesIcon,
  Workflow,
  ZapIcon
} from "@envoyos/ui/icons"
import { Schema } from "effect"
import { useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { RuleEditor } from "../components/RuleEditor.tsx"

const stages = {
  scan: [ShieldCheckIcon, "Scan file"],
  ocr: [FileTextIcon, "Extract text"],
  approval: [ShieldCheckIcon, "Owner approval"],
  notify: [MailIcon, "Notify owner"],
  wait: [ClockIcon, "Wait"],
  job: [Workflow, "Run job"],
  generate: [SparklesIcon, "Generate text"],
  connection: [ZapIcon, "Connected account"]
} as const

/** @internal */
export function AutomationsScreen() {
  const { view, operator, notify, href } = useScreen()
  const { result, refresh } = useQuery(operator.list({ ...view, id: "", before: "" }))
  const { result: mutation, submitExit } = useMutation(operator.command("changeRule"))
  const [editor, edit] = useState<typeof Inventory.Type.definitions[number] | "new">()
  const [error, setError] = useState("")
  const [checked, check] = useState<typeof Rule.Type>()
  const inventory = result._tag === "Success" ? Schema.decodeUnknownOption(Inventory)(result.value[0]) : undefined

  if (result._tag === "Initial") return <p className="p-6 text-fg-muted">Loading automations…</p>
  if (inventory?._tag !== "Some") {
    return (
      <div className="p-6">
        {result._tag === "Success"
          ? "Install an app with events to create your first automation."
          : "Could not load automations."}
      </div>
    )
  }

  const { apps, definitions, recent } = inventory.value
  const act = (row: typeof Change.Type) => {
    setError("")
    void submitExit({ row, key: crypto.randomUUID(), value: "" }).then((exit) => {
      if (exit._tag === "Failure") {
        setError("Could not apply this change. Check the mappings, grants and current revision.")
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

  return (
    <div className="mx-auto grid w-full max-w-5xl gap-5 p-4 @xl:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold">
            {editor ? editor === "new" ? "New automation" : "Edit automation" : "Automations"}
          </h2>
          <p className="mt-1 text-xs text-fg-muted">
            {editor
              ? "Choose the fields each step can use."
              : "Run approved actions when an application publishes an event."}
          </p>
        </div>
        {!editor && (
          <Button variant="primary" disabled={!apps.some((a) => a.events.length)} onClick={() => edit("new")}>
            <PlusIcon />New automation
          </Button>
        )}
      </header>
      {error && <p role="alert" className="text-danger-fg">{error}</p>}
      {editor ?
        (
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
            busy={mutation.waiting}
          />
        ) :
        (
          <>
            {!definitions.length && (
              <div className="rounded-xl border border-dashed border-hairline py-14 text-center text-fg-muted">
                {apps.some((a) => a.events.length)
                  ? "Create a rule to connect an event to a job or notification."
                  : "Grant an installed app access to publish events first."}
              </div>
            )}
            {definitions.map(({ id, definition, revision, paused }) => {
              const source = apps.find((a) => a.id === definition.source)
              const runs = recent.filter((r) => r.rule === id)
              return (
                <section key={id} className="min-w-0 rounded-xl border border-hairline">
                  <div className="flex flex-wrap items-center gap-2 p-4">
                    <div className="mr-auto min-w-0 max-sm:w-full break-words">
                      <h3 className="flex items-center gap-2 font-semibold">
                        <span
                          className={paused ? "size-2 rounded-full bg-fg-muted" : "size-2 rounded-full bg-emerald-500"}
                        />
                        {definition.name}
                      </h3>
                      <p className="mt-1 text-xs text-fg-muted">
                        {paused ? "Paused" : "Active"} · Version {revision} · {definition.daily}{" "}
                        runs per day{definition.maxCost > 0 ? " · $" + definition.maxCost / 1000000 + " per run" : ""}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      disabled={mutation.waiting}
                      onClick={() => act({ _tag: "pause", id, revision, paused: !paused })}
                    >
                      {paused ? <PlayIcon /> : <PauseIcon />}
                      {paused ? "Resume" : "Pause"}
                    </Button>
                    <Button onClick={() => edit({ id, definition, revision, paused })}>Edit rule</Button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 border-y border-hairline bg-field/40 p-4 text-xs">
                    <span className="inline-flex max-w-full items-center gap-2 break-all rounded-md bg-accent-100 px-2 py-1.5 text-accent-700">
                      <ZapIcon size={14} />
                      {source?.name ?? "Unavailable"} · {definition.topic}
                    </span>
                    {definition.steps.map((step, i) => {
                      const [Icon, title] = stages[step._tag]
                      return (
                        <span key={i} className="inline-flex items-center gap-2">
                          <ArrowRightIcon size={13} className="text-fg-muted" />
                          <span className="inline-flex items-center gap-1.5 rounded-md border border-hairline px-2 py-1.5">
                            <Icon size={14} className="text-fg-muted" />
                            {step._tag === "job" ? step.job : title}
                          </span>
                        </span>
                      )
                    })}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs text-fg-muted">
                    <span>
                      {definition.filter
                        ? definition.filter.field + " = " + definition.filter.equals
                        : "All matching events"}
                    </span>
                    <span>{runs.length ? new Date(runs[0].created).toLocaleString() : "Awaiting the first event"}</span>
                  </div>
                </section>
              )
            })}
            {!!recent.length && (
              <section>
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="font-medium">Recent runs</h3>
                  <Button variant="ghost" onClick={refresh}>Refresh</Button>
                </div>
                <div className="divide-y divide-hairline rounded-xl border border-hairline">
                  {recent.map((run) => {
                    const rule = definitions.find((r) => r.id === run.rule)
                    return (
                      <details key={run.id} className="px-4 py-3" open={run.state === "approval"}>
                        <summary className="cursor-pointer text-xs">
                          <span className="ml-1 font-medium">{rule?.definition.name} · v{run.revision}</span>
                          <span className="whitespace-nowrap text-fg-muted max-sm:ml-4 max-sm:block sm:ml-3">
                            {new Date(run.created).toLocaleString()}
                          </span>
                          <span className="font-medium max-sm:ml-4 sm:float-right">
                            {run.state === "approval" ? "Awaiting approval" : run.state}
                          </span>
                        </summary>
                        <div className="mt-3 grid gap-2 text-xs text-fg-muted">
                          {run.history.map((entry, index) => (
                            <div key={index} className="flex flex-wrap gap-2">
                              <span className="tabular-nums">{new Date(entry.at).toLocaleTimeString()}</span>Step{" "}
                              {entry.step + 1} · {entry.outcome} <code className="break-all">{entry.reference}</code>
                            </div>
                          ))}
                          <span className="break-all">
                            <a href={href("traces", run.trace)} className="text-accent hover:underline">
                              Trace {run.trace}
                            </a>{" "}
                            · AI cost ${run.cost / 1000000}
                          </span>
                          {run.state === "approval" && (
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="mr-auto">Expires {new Date(run.due).toLocaleString()}</span>
                              {[false, true].map((approve) => (
                                <Button
                                  key={String(approve)}
                                  variant={approve ? "primary" : "secondary"}
                                  disabled={mutation.waiting || rule?.revision !== run.revision || !!rule?.paused ||
                                    run.due <= Date.now()}
                                  onClick={() => act({ _tag: "decide", id: run.id, step: run.step, approve })}
                                >
                                  {approve ? "Approve" : "Reject"}
                                </Button>
                              ))}
                            </div>
                          )}
                          {run.state === "failed" && (
                            <div>
                              <Button
                                disabled={mutation.waiting || rule?.revision !== run.revision || !!rule?.paused}
                                onClick={() => act({ _tag: "replay", id: run.id })}
                              >
                                Retry step with original key
                              </Button>
                            </div>
                          )}
                        </div>
                      </details>
                    )
                  })}
                </div>
              </section>
            )}
          </>
        )}
    </div>
  )
}
