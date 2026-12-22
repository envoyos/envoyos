/**
 * The retention policy form and the last retention pass.
 * @stability unstable
 * @since 0.0.1
 */
import type { RetentionStatus } from "@envoyos/api/Workspace"
import { retentionCategories, type RetentionCategory, retentionLimits } from "@envoyos/protocol/Retention"
import { origins } from "@envoyos/react/Branding"
import { Button } from "@envoyos/ui/button"
import { Field, FieldDescription, FieldError } from "@envoyos/ui/field"
import type { Format } from "@envoyos/ui/format"
import { useFormat } from "@envoyos/ui/format-provider"
import { Input } from "@envoyos/ui/input"
import { Switch } from "@envoyos/ui/switch"
import { useForm, useStore } from "@tanstack/react-form"
import { Exit, Option, Schema } from "effect"
import { useEffect, useState } from "react"

import { useAtomRefresh } from "@envoyos/react/Runtime"

import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { display } from "../../../lib/displayValue.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import { changeRetention, retentionAtom } from "../atoms/retention.ts"
import {
  categoryNames,
  changeOf,
  draftOf,
  lastPass,
  rejectedCategory,
  type RetentionDraft,
  RetentionFormValues,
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

function samePolicy(left: RetentionDraft, right: RetentionDraft) {
  return left.forever === right.forever &&
    retentionCategories.every((category) => left.days[category] === right.days[category])
}

function windowLength(target: string, days: number, format: Format) {
  const schedule = targetSchedules[target]
  const hours = Math.round(days * 24)

  if (schedule) return schedule
  if (days === 0) return "Removed as soon as it expires."
  if (days < 1) return "Kept " + hours + (hours === 1 ? " hour." : " hours.")

  return "Kept " + format.number(days) + (days === 1 ? " day." : " days.")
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
  const format = useFormat()
  const pass = lastPass(runs, category)

  if (!pass) return <p className="text-fg-muted">Not run yet.</p>

  return (
    <>
      <p className="text-fg-muted tabular-nums">
        Last run {display("ranAt", pass.ranAt)}. {format.number(pass.deleted)} {pass.deleted === 1 ? "row" : "rows"}
        {" "}
        removed.
      </p>
      <Unfinished runs={pass.unfinished} />
    </>
  )
}

/**
 * Edit the whole policy against the revision it was read at. A stale save keeps the draft and offers a reload.
 * `sample` renders the layout for the loading skeleton without saving.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RetentionForm({ status, sample = false }: { status: Status; sample?: boolean }) {
  const { notify } = useScreen()
  const format = useFormat()
  const save = useWrite(changeRetention)
  const refresh = useAtomRefresh(retentionAtom)
  const pending = sample
  const [basis, setBasis] = useState({ revision: status.revision, draft: draftOf(status.policy) })
  const [refusal, setRefusal] = useState<Refusal>()
  const stale = refusal?.tag === "Conflict"
  const saving = save.pending
  const form = useForm({
    defaultValues: basis.draft,
    validators: { onChange: Schema.toStandardSchemaV1(RetentionFormValues) },
    onSubmit: ({ value }) => {
      const change = changeOf(value, basis.revision)
      if (!change || stale) return

      setRefusal(undefined)
      return save.submit(change).then((exit) => {
        if (Exit.isSuccess(exit)) {
          setBasis((current) => ({ ...current, draft: value }))
          notify("Retention saved")
          return
        }

        const failure = Option.getOrUndefined(Exit.findErrorOption(exit))

        setRefusal({
          tag: failure?._tag,
          category: failure?._tag === "Invalid" ? rejectedCategory(failure.field) : undefined
        })
        if (failure?._tag === "Conflict") refresh()
      })
    }
  })
  const draft = useStore(form.store, (state) => state.values)
  const valid = useStore(form.store, (state) => state.canSubmit)
  const clean = samePolicy(draft, basis.draft)

  function follow() {
    const next = draftOf(status.policy)

    setBasis({ revision: status.revision, draft: next })
    form.reset(next)
  }

  // Follow a newer saved policy unless the owner is editing or has a stale save to resolve.
  useEffect(() => {
    if (status.revision === basis.revision || !clean || stale || saving) return

    follow()
  }, [status.revision, basis.revision, clean, stale, saving])

  return (
    <form
      className="grid max-w-[840px] gap-5 px-3 py-4 @min-[720px]:px-[22px]"
      onSubmit={(event) => {
        event.preventDefault()
        if (!clean) void form.handleSubmit()
      }}
    >
      <p className="text-fg-muted">Choose how long EnvoyOS keeps history. Older records are removed every hour.</p>
      <div className="divide-y divide-hairline rounded-xl border border-hairline">
        {retentionCategories.map((category) => {
          const { minimum, maximum } = retentionLimits[category]
          const forever = category === "audit" && draft.forever
          const refused = refusal?.category === category
          const id = "retention-" + category
          const range = format.number(minimum) + " to " + format.number(maximum) + " days"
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
                  <form.Field name="forever">
                    {(field) => (
                      <label className="flex items-center justify-between gap-2 text-[13px]">
                        Keep forever
                        <Switch
                          checked={field.state.value}
                          disabled={pending || saving}
                          onCheckedChange={(checked) => field.handleChange(checked === true)}
                        />
                      </label>
                    )}
                  </form.Field>
                )}
                {!forever && (
                  <form.Field name={`days.${category}`}>
                    {(field) => {
                      const problem = fieldError(field.state.meta)

                      return (
                        <Field invalid={!!problem || refused}>
                          <div className="flex items-center gap-2">
                            <Input
                              id={id}
                              type="number"
                              inputMode="numeric"
                              min={minimum}
                              max={maximum}
                              step={1}
                              value={field.state.value}
                              disabled={pending || saving}
                              onBlur={field.handleBlur}
                              onChange={(event) => {
                                field.handleChange(event.currentTarget.value)
                                if (refused) setRefusal(undefined)
                              }}
                            />
                            <span className="text-fg-muted">days</span>
                          </div>
                          {problem
                            ? <FieldError id={id + "-range"}>{problem}</FieldError>
                            : refused
                            ? <FieldError id={id + "-range"}>The server refused this value. Use {range}.</FieldError>
                            : (
                              <FieldDescription id={id + "-range"}>
                                {range + (standard === null ? "." : ". Default " + format.number(standard) + ".")}
                              </FieldDescription>
                            )}
                        </Field>
                      )
                    }}
                  </form.Field>
                )}
              </div>
            </div>
          )
        })}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" loading={saving} disabled={pending || saving || !valid || clean || stale}>
          Save changes
        </Button>
        {stale && (
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              follow()
              setRefusal(undefined)
            }}
          >
            Reload
          </Button>
        )}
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
                    <TargetName target={item.target} /> {windowLength(item.target, item.days, format)}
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
