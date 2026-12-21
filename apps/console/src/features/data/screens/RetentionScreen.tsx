/**
 * Choose how long each kind of history is kept and review the last retention pass.
 * @stability unstable
 * @since 0.0.1
 */
import { RetentionStatus } from "@envoyos/api/Workspace"
import { retentionCategories, type RetentionCategory, retentionLimits } from "@envoyos/protocol/Retention"
import { origins } from "@envoyos/react/Branding"
import { useMutation } from "@envoyos/react/Requests"
import { Invalid } from "@envoyos/sdk/Errors"
import { Button } from "@envoyos/ui/button"
import { Input } from "@envoyos/ui/input"
import { Switch } from "@envoyos/ui/switch"
import { Cause, Option, Predicate, Schema } from "effect"
import { useEffect, useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { display } from "../../../lib/records.ts"
import { listView } from "../../../lib/routeView.ts"
import {
  categoryNames,
  changeOf,
  dayError,
  draftOf,
  lastPass,
  rejectedCategory,
  type RetentionDraft,
  saveFailure,
  targetNames,
  targetSchedules
} from "../model/retention.ts"

type Status = typeof RetentionStatus.Type
type Run = Status["runs"][number]

interface Refusal {
  readonly tag: string | undefined
  readonly category: RetentionCategory | undefined
}

const decodeStatus = Schema.decodeUnknownOption(RetentionStatus)

function samePolicy(left: RetentionDraft, right: RetentionDraft) {
  return left.forever === right.forever &&
    retentionCategories.every((category) => left.days[category] === right.days[category])
}

function windowLength(target: string, days: number) {
  const schedule = targetSchedules[target]
  const hours = Math.round(days * 24)

  if (schedule) return schedule
  if (days === 0) return "Removed as soon as it expires."
  if (days < 1) return "Kept " + hours + (hours === 1 ? " hour." : " hours.")

  return "Kept " + days.toLocaleString() + (days === 1 ? " day." : " days.")
}

function TargetName({ target }: { target: string }) {
  const name = targetNames[target]

  return name ? <span title={target}>{name}</span> : <code>{target}</code>
}

function Unfinished({ runs }: { runs: ReadonlyArray<Run> }) {
  return runs.map((run) => (
    <p key={run.target} className={run.failure ? "text-danger" : "text-fg-muted"}>
      {run.failure
        ? (
          <>
            <TargetName target={run.target} /> failed with <code>{run.failure}</code>.
          </>
        )
        : (
          <>
            <TargetName target={run.target} /> reached its time limit. It continues next hour.
          </>
        )}
    </p>
  ))
}

function LastPass({ runs, category }: { runs: Status["runs"]; category: Run["category"] }) {
  const pass = lastPass(runs, category)

  if (!pass) return <p className="text-fg-muted">Not run yet.</p>

  return (
    <>
      <p className="text-fg-muted tabular-nums">
        Last run {display("ranAt", pass.ranAt)}. {pass.deleted.toLocaleString()} {pass.deleted === 1 ? "row" : "rows"}
        {" "}
        removed.
      </p>
      <Unfinished runs={pass.unfinished} />
    </>
  )
}

function RetentionForm({ status }: { status: Status }) {
  const { operator, view, pending, notify } = useScreen()
  const { result, submitExit } = useMutation(operator.command("changeRetention"))
  const [basis, setBasis] = useState({ revision: status.revision, draft: draftOf(status.policy) })
  const [draft, setDraft] = useState(basis.draft)
  const [refusal, setRefusal] = useState<Refusal>()
  const clean = samePolicy(draft, basis.draft)
  const stale = refusal?.tag === "Conflict"
  const change = changeOf(draft, basis.revision)
  const saving = result.waiting

  // Follow a newer saved policy unless the owner is editing or has a stale save to resolve.
  useEffect(() => {
    if (status.revision === basis.revision || !clean || stale || saving) return

    const next = draftOf(status.policy)
    setBasis({ revision: status.revision, draft: next })
    setDraft(next)
  }, [status, basis.revision, clean, stale, saving])

  function reload() {
    const next = draftOf(status.policy)

    setBasis({ revision: status.revision, draft: next })
    setDraft(next)
    setRefusal(undefined)
  }

  function save() {
    if (!change || clean || stale) return

    setRefusal(undefined)
    void submitExit({ row: change, value: "", key: crypto.randomUUID() }).then((exit) => {
      if (exit._tag === "Success") {
        setBasis((current) => ({ ...current, draft }))
        if (operator.preview) operator.list(listView(view)).invalidate()
        notify("Retention saved")
        return
      }

      const error = Option.getOrUndefined(Cause.findErrorOption(exit.cause))
      const tag = Predicate.isObject(error) && typeof error._tag === "string" ? error._tag : undefined
      const category = Schema.is(Invalid)(error) ? rejectedCategory(error.field) : undefined

      setRefusal({ tag, category })
      if (tag === "Conflict") operator.list(listView(view)).invalidate()
    })
  }

  function edit(category: RetentionCategory, value: string) {
    setDraft((current) => ({ ...current, days: { ...current.days, [category]: value } }))
    if (refusal?.category === category) setRefusal(undefined)
  }

  return (
    <form
      className="grid max-w-[840px] gap-5 px-3 py-4 @min-[720px]:px-[22px]"
      onSubmit={(event) => {
        event.preventDefault()
        save()
      }}
    >
      <p className="text-fg-muted">Choose how long EnvoyOS keeps history. Older records are removed every hour.</p>
      <div className="divide-y divide-hairline rounded-xl border border-hairline">
        {retentionCategories.map((category) => {
          const { minimum, maximum } = retentionLimits[category]
          const forever = category === "audit" && draft.forever
          const refused = refusal?.category === category
          const problem = forever ? undefined : dayError(category, draft.days[category])
          const id = "retention-" + category
          const range = minimum.toLocaleString() + " to " + maximum.toLocaleString() + " days"
          const standard = status.defaults[category]

          return (
            <div
              key={category}
              className="grid gap-3 p-4 text-xs @min-[640px]:grid-cols-[1fr_auto] @min-[640px]:items-start"
            >
              <div className="grid min-w-0 gap-1">
                <label htmlFor={id} className="text-[13px] font-medium text-fg">{categoryNames[category]}</label>
                {category === "audit" && <p className="text-fg-muted">Audit log. Kept at least {minimum} days.</p>}
                {category === "files" && <p className="text-fg-muted">Space is freed after this many days.</p>}
                <LastPass runs={status.runs} category={category} />
              </div>
              <div className="grid gap-1.5 @min-[640px]:w-48">
                {category === "audit" && (
                  <label className="flex items-center justify-between gap-2 text-[13px]">
                    Keep forever
                    <Switch
                      checked={draft.forever}
                      disabled={pending || saving}
                      onCheckedChange={(checked) => setDraft((current) => ({ ...current, forever: checked === true }))}
                    />
                  </label>
                )}
                {!forever && (
                  <>
                    <div className="flex items-center gap-2">
                      <Input
                        id={id}
                        type="number"
                        inputMode="numeric"
                        min={minimum}
                        max={maximum}
                        step={1}
                        value={draft.days[category]}
                        disabled={pending || saving}
                        aria-invalid={!!problem || refused}
                        aria-describedby={id + "-range"}
                        onChange={(event) => edit(category, event.currentTarget.value)}
                      />
                      <span className="text-fg-muted">days</span>
                    </div>
                    <p id={id + "-range"} className={problem || refused ? "text-danger" : "text-fg-muted"}>
                      {problem ?? (refused
                        ? "The server refused this value. Use " + range + "."
                        : range + (standard === null ? "." : ". Default " + standard.toLocaleString() + "."))}
                    </p>
                  </>
                )}
              </div>
            </div>
          )
        })}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" loading={saving} disabled={pending || saving || !change || clean || stale}>
          Save changes
        </Button>
        {stale && <Button type="button" variant="secondary" onClick={reload}>Reload</Button>}
        {refusal && (
          <p role="alert" className="text-danger">
            {saveFailure(refusal.tag)}{" "}
            {refusal.tag === "FreshSignInRequired" && (
              <a className="underline" href={origins("app").account + "?destination=console"}>
                Sign in again to continue
              </a>
            )}
          </p>
        )}
      </div>
      <section className="grid gap-2 text-xs">
        <h2 className="text-[13px] font-medium">Fixed windows</h2>
        <p className="text-fg-muted">Protocol and security records use set windows that can’t be changed.</p>
        {status.fixed.length ?
          (
            <ul className="grid gap-2">
              {status.fixed.map((item) => (
                <li key={item.target} className="grid gap-0.5">
                  <p>
                    <TargetName target={item.target} /> {windowLength(item.target, item.days)}
                  </p>
                  <Unfinished
                    runs={status.runs.filter((run) =>
                      run.target === item.target && (!run.complete || run.failure !== null)
                    )}
                  />
                </li>
              ))}
            </ul>
          ) :
          <p className="text-fg-muted">No fixed windows.</p>}
      </section>
    </form>
  )
}

/**
 * Show the retention policy from the page's one row, or a notice when the row does not decode.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RetentionScreen() {
  const { rows } = useScreen()
  const status = Option.getOrUndefined(decodeStatus(rows[0]))

  if (!status) return <p role="status" className="p-5 text-fg-muted">Retention settings aren’t available yet.</p>

  return <RetentionForm status={status} />
}
