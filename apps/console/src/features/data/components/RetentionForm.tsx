/**
 * The retention policy form and the last retention pass.
 * @stability unstable
 * @since 0.0.1
 */
import type { RetentionStatus } from "@envoyos/api/Workspace"
import { retentionCategories, type RetentionCategory, retentionLimits } from "@envoyos/protocol/Retention"
import { origins } from "@envoyos/react/Branding"
import { useAtomRefresh } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { Field, FieldError } from "@envoyos/ui/field"
import { useFormat } from "@envoyos/ui/format-provider"
import { NumberInput } from "@envoyos/ui/number-input"
import { SettingsList } from "@envoyos/ui/settings-list"
import { Switch } from "@envoyos/ui/switch"
import { useForm, useStore } from "@tanstack/react-form"
import { Exit, Option, Schema } from "effect"
import { useEffect, useState } from "react"

import { PageColumn, PageHeader } from "../../../components/PageHeader.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import { changeRetention, retentionAtom } from "../atoms/retention.ts"
import {
  changeOf,
  draftOf,
  lastCleanup,
  rejectedCategory,
  type RetentionDraft,
  RetentionFormValues,
  saveFailure
} from "../model/retention.ts"
import { whenPhrase } from "../model/whenPhrase.ts"
import { CleanupTable } from "./CleanupTable.tsx"
import { RetentionRow } from "./RetentionRow.tsx"

type Status = typeof RetentionStatus.Type
interface Refusal {
  readonly tag: string | undefined
  readonly category: RetentionCategory | undefined
}

function samePolicy(left: RetentionDraft, right: RetentionDraft) {
  return left.forever === right.forever &&
    retentionCategories.every((category) => left.days[category] === right.days[category])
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
  const [basis, setBasis] = useState({ revision: status.revision, draft: draftOf(status.policy) })
  const [refusal, setRefusal] = useState<Refusal>()
  const stale = refusal?.tag === "Conflict"
  const saving = save.pending
  const disabled = sample || saving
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

  const cleanup = lastCleanup(status.runs)
  const defaults = draftOf(status.defaults)

  return (
    <PageColumn kind="form" className="pb-16">
      <form
        noValidate
        className="grid gap-6"
        onSubmit={(event) => {
          event.preventDefault()
          if (!clean) void form.handleSubmit()
        }}
      >
        <div className="grid gap-3">
          <PageHeader
            actions={
              <>
                {stale ?
                  (
                    <Button
                      variant="secondary"
                      onClick={() => {
                        follow()
                        setRefusal(undefined)
                      }}
                    >
                      Reload
                    </Button>
                  ) :
                  !samePolicy(draft, defaults) && (
                    <Button
                      variant="ghost"
                      disabled={disabled}
                      onClick={() => {
                        form.setFieldValue("days", defaults.days)
                        form.setFieldValue("forever", defaults.forever)
                      }}
                    >
                      Use defaults
                    </Button>
                  )}
                <Button type="submit" loading={saving} disabled={disabled || clean || stale}>Save changes</Button>
              </>
            }
          >
            <p className="px-1 text-xs leading-5 text-fg-muted tabular-nums">
              {cleanup
                ? format.number(cleanup.deleted) + " old records removed " + whenPhrase(cleanup.ranAt, format)
                : "Old records are removed every hour"}
            </p>
          </PageHeader>
          {refusal && (
            <p role="alert" className="px-1 text-xs text-danger-fg">
              {saveFailure(refusal.tag)}{" "}
              {refusal.tag === "FreshSignInRequired" && (
                <a className="underline" href={origins("app").account + "?destination=console"}>
                  Sign in again to continue
                </a>
              )}
            </p>
          )}
          <SettingsList aria-label="How long to keep history">
            {retentionCategories.map((category) => {
              const { minimum, maximum } = retentionLimits[category]
              const forever = category === "audit" && draft.forever
              const refused = refusal?.category === category
              const id = "retention-" + category

              return (
                <RetentionRow key={category} category={category} runs={status.runs} field={id}>
                  {category === "audit" && (
                    <form.Field name="forever">
                      {(field) => (
                        <label className="flex items-center gap-2 pe-2 text-fg-muted">
                          Forever
                          <Switch
                            size="sm"
                            checked={field.state.value}
                            disabled={disabled}
                            onCheckedChange={(checked) => field.handleChange(checked === true)}
                          />
                        </label>
                      )}
                    </form.Field>
                  )}
                  <form.Field name={`days.${category}`}>
                    {(field) => {
                      const problem = forever ? undefined : fieldError(field.state.meta) ??
                        (refused
                          ? "Use " + format.number(minimum) + " to " + format.number(maximum) + " days."
                          : undefined)

                      return (
                        <Field invalid={!!problem} className="w-36">
                          <NumberInput
                            id={id}
                            unit="days"
                            largeStep={10}
                            value={forever ? null : field.state.value}
                            disabled={disabled || forever}
                            onBlur={field.handleBlur}
                            onValueChange={(value) => {
                              field.handleChange(value)
                              if (refused) setRefusal(undefined)
                            }}
                          />
                          {problem && <FieldError id={id + "-problem"}>{problem}</FieldError>}
                        </Field>
                      )
                    }}
                  </form.Field>
                </RetentionRow>
              )
            })}
          </SettingsList>
        </div>
        <CleanupTable status={status} />
      </form>
    </PageColumn>
  )
}
