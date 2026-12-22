/**
 * Review model access, tool destinations and per-run limits before activating a policy revision.
 * @stability unstable
 * @since 0.0.1
 */
import type { AgentSummary } from "@envoyos/api/Agents"
import type { Definition } from "@envoyos/protocol/Agents"
import type { Profile } from "@envoyos/protocol/ai/Profiles"
import { Button } from "@envoyos/ui/button"
import { Checkbox } from "@envoyos/ui/checkbox"
import { DialogBody, DialogClose, DialogFooter } from "@envoyos/ui/dialog"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { Input } from "@envoyos/ui/input"
import { ProviderMark } from "@envoyos/ui/provider-mark"
import { Textarea } from "@envoyos/ui/textarea"
import { useForm, useStore } from "@tanstack/react-form"
import { Exit, Schema } from "effect"
import { useEffect, useMemo } from "react"

import { Choice } from "../../../components/Choice.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage, failureTag } from "../../../lib/failureMessage.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import { humanize } from "../../../lib/humanize.ts"
import { saveAgent } from "../atoms/agents.ts"
import {
  type AgentBinding,
  type Application,
  grantKey,
  grantName,
  modelChoices,
  operationsFor,
  sameGrant,
  toolsFor
} from "../model/agentAccess.ts"
import { agentForm, type AgentFormValues } from "../model/agentForm.ts"

type Props = {
  app: Application
  initial: typeof Definition.Type | undefined
  current: typeof AgentSummary.Type | undefined
  template: Application["templates"][number] | undefined
  models: ReadonlyArray<typeof Profile.Type>
  bindings: ReadonlyArray<AgentBinding>
  close: () => void
  back: () => void
  saving: (pending: boolean) => void
}

/**
 * Creates or edits an agent's policy revision for `app`, then activates it.
 * @internal
 */
export function AgentForm({ app, template, current, initial, models, bindings, close, back, saving }: Props) {
  const { href, notify } = useScreen()
  const save = useWrite(saveAgent(current?.id ?? "new"))

  const options = modelChoices(app, models)
  const tools = toolsFor(app, bindings)
  const provided = operationsFor(app)
  const missing = template?.operations?.filter((name) => !tools.some(({ grant }) => grant.operation === name))
  const schema = useMemo(
    () =>
      agentForm({
        app: app.id,
        previous: current && { id: current.id, revision: current.revision },
        initial
      }),
    [app.id, current, initial]
  )

  const defaultValues: typeof AgentFormValues.Encoded = {
    name: initial?.name ?? template?.name ?? "",
    instructions: initial?.instructions ?? template?.instructions ?? "",
    profile: initial?.profile ?? "",
    privacy: initial?.privacy ?? "",
    setup: initial?.setup ?? [],
    grants: initial?.grants ?? [],
    spend: String((initial?.maxCost ?? 50000) / 1000000),
    turns: String(initial?.maxTurns ?? 5),
    calls: String(initial?.maxTools || 4),
    tokens: String(initial?.maxTokens ?? 1024),
    seconds: String((initial?.timeout ?? 120000) / 1000)
  }

  const form = useForm({
    defaultValues,
    validators: { onChange: Schema.toStandardSchemaV1(schema) },
    onSubmit: ({ value }) =>
      save.submit(Schema.decodeSync(schema)(value)).then((exit) => {
        if (Exit.isFailure(exit)) return

        notify(current ? "Agent updated" : "Agent created")
        close()
      })
  })

  const role = useStore(form.store, (state) => state.values.profile)
  const privacy = useStore(form.store, (state) => state.values.privacy)
  const setup = useStore(form.store, (state) => state.values.setup)
  const grants = useStore(form.store, (state) => state.values.grants)

  const selected = options.find((item) => item.id === role)
  const stale = grants.filter((grant) => ![...tools, ...provided].some((item) => sameGrant(grant, item.grant)))

  useEffect(() => {
    saving(save.pending)
  }, [saving, save.pending])

  return (
    <form
      noValidate
      className="flex min-h-0 flex-col"
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <DialogBody className="grid grid-cols-1 gap-4 text-[13px]">
        <form.Field name="name">
          {(field) => (
            <Field invalid={!!fieldError(field.state.meta)}>
              <FieldLabel>Agent name</FieldLabel>
              <Input
                maxLength={128}
                placeholder="inbox-digest"
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.currentTarget.value)}
              />
              {fieldError(field.state.meta) && <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>}
            </Field>
          )}
        </form.Field>
        <form.Field name="instructions">
          {(field) => (
            <Field invalid={!!fieldError(field.state.meta)}>
              <FieldLabel>Instructions</FieldLabel>
              <Textarea
                rows={3}
                maxLength={32768}
                placeholder="What should this agent do?"
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.currentTarget.value)}
              />
              {fieldError(field.state.meta) && <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>}
            </Field>
          )}
        </form.Field>
        <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <form.Field name="profile">
            {(field) => (
              <Field invalid={!!fieldError(field.state.meta)}>
                <Choice
                  label="Model role"
                  value={field.state.value}
                  options={options.map(({ id, item }) => ({
                    id,
                    name: id === item.name ? item.name : humanize(id) + " / " + item.name,
                    icon: <ProviderMark provider={item.provider} />
                  }))}
                  change={(id) => {
                    const option = options.find((item) => item.id === id)
                    if (!option) return

                    field.handleChange(id)
                    form.setFieldValue(
                      "privacy",
                      option.privacy.find((level) => level === privacy) ??
                        option.privacy.find((level) => level === "internal") ?? option.privacy[0] ?? ""
                    )
                    form.setFieldValue(
                      "tokens",
                      String(Math.min(Number(form.getFieldValue("tokens")) || 1024, option.item.maxTokens))
                    )
                  }}
                />
                {fieldError(field.state.meta) && <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>}
              </Field>
            )}
          </form.Field>
          <form.Field name="privacy">
            {(field) => (
              <Field invalid={!!fieldError(field.state.meta)}>
                <Choice
                  label="Input privacy"
                  options={selected?.privacy.map((id) => ({ id, name: humanize(id) })) ?? []}
                  value={field.state.value}
                  change={field.handleChange}
                />
                {fieldError(field.state.meta) && <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>}
              </Field>
            )}
          </form.Field>
        </div>
        {app.setup?.map((slot) => (
          <label key={slot} className="flex items-center gap-2">
            <Checkbox
              checked={setup.includes(slot)}
              onCheckedChange={(on) =>
                form.setFieldValue("setup", on ? [...setup, slot] : setup.filter((name) => name !== slot))}
            />Request account setup for {slot}
          </label>
        ))}
        {!options.length && (
          <p className="text-xs text-fg-muted">
            Assign a role with structured output in{" "}
            <a className="text-fg underline" href={href("ai-access")}>Model access</a>.
          </p>
        )}
        <section className="grid gap-2 border-t border-hairline pt-4">
          <h3 className="font-medium">Tool access</h3>
          {tools.map(({ grant, slot, provider }) => {
            const checked = grants.some((item) => sameGrant(item, grant))

            return (
              <label
                key={grant.binding + grant.operation}
                className="flex cursor-pointer items-center gap-3 rounded-lg border border-hairline p-3 hover:bg-hover"
              >
                <Checkbox
                  checked={checked}
                  onCheckedChange={(on) =>
                    form.setFieldValue(
                      "grants",
                      on ? [...grants, grant] : grants.filter((item) => !sameGrant(item, grant))
                    )}
                />
                <ProviderMark provider={provider} />
                <span className="grid min-w-0 flex-1 gap-0.5 wrap-anywhere">
                  <span>{humanize(grant.operation)}</span>
                  <span className="text-xs text-fg-muted">{slot} / {grant.target}</span>
                </span>
                {template?.operations?.includes(grant.operation) && (
                  <span className="text-xs text-fg-muted">Suggested</span>
                )}
              </label>
            )
          })}
          {provided.map(({ grant, title, description, risk }) => {
            const checked = grants.some((item) => sameGrant(item, grant))

            return (
              <label
                key={grantKey(grant)}
                className="flex cursor-pointer items-center gap-3 rounded-lg border border-hairline p-3 hover:bg-hover"
              >
                <Checkbox
                  checked={checked}
                  onCheckedChange={(on) =>
                    form.setFieldValue(
                      "grants",
                      on ? [...grants, grant] : grants.filter((item) => !sameGrant(item, grant))
                    )}
                />
                <span className="grid min-w-0 flex-1 gap-0.5 wrap-anywhere">
                  <span title={grantName(grant)}>{title}</span>
                  <span className="text-xs text-fg-muted">{description}</span>
                </span>
                <span className="text-xs text-fg-muted">{risk === "write" ? "Approval required" : "Reads only"}</span>
              </label>
            )
          })}
          {!!stale.length && (
            <div className="text-xs text-warning-fg">
              Access changed for {stale.map(grantName).join(", ")}.{" "}
              <button
                type="button"
                className="underline"
                onClick={() => form.setFieldValue("grants", grants.filter((item) => !stale.includes(item)))}
              >
                Remove outdated grants
              </button>
            </div>
          )}
          {missing?.length ?
            (
              <p className="wrap-anywhere text-xs text-fg-muted">
                Unavailable tools: {missing.join(", ")}.{" "}
                <a href={href("bindings")} className="underline">Manage app access</a>
              </p>
            )
            : !tools.length && !provided.length && <p className="text-xs text-fg-muted">No tools for this app.</p>}
        </section>
        <section className="grid gap-3 border-t border-hairline pt-4">
          <h3 className="font-medium">Limits per run</h3>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <form.Field name="spend">
              {(field) => (
                <Field invalid={!!fieldError(field.state.meta)}>
                  <FieldLabel>Spend (USD)</FieldLabel>
                  <Input
                    inputMode="decimal"
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.currentTarget.value)}
                  />
                  {fieldError(field.state.meta) && <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>}
                </Field>
              )}
            </form.Field>
            {([
              ["turns", "Turns", 64],
              ["tokens", "Tokens per turn", Math.min(selected?.item.maxTokens ?? 65536, 65536)],
              ["seconds", "Timeout (sec)", 86400],
              ["calls", "Tool calls", 32]
            ] as const).map(([key, label, max]) =>
              key === "calls" && !grants.length && !setup.length
                ? null
                : (
                  <form.Field key={key} name={key}>
                    {(field) => (
                      <Field invalid={!!fieldError(field.state.meta)}>
                        <FieldLabel>{label}</FieldLabel>
                        <Input
                          type="number"
                          min={1}
                          max={max}
                          step={key === "seconds" ? 0.001 : 1}
                          value={field.state.value}
                          onBlur={field.handleBlur}
                          onChange={(event) => field.handleChange(event.currentTarget.value)}
                        />
                        {fieldError(field.state.meta) && (
                          <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>
                        )}
                      </Field>
                    )}
                  </form.Field>
                )
            )}
          </div>
        </section>
        {initial?.automaticTask && (
          <p className="wrap-anywhere text-xs text-warning-fg">Automatic task: {initial.automaticTask}</p>
        )}
        {save.failure && (
          <p role="alert" className="text-xs text-danger">
            {failureTag(save.result) === "Conflict"
              ? "The policy changed. Reopen it to review the latest revision."
              : failureMessage(save.result) ?? "Couldn’t save. Check your sign-in and app permissions."}
          </p>
        )}
      </DialogBody>
      <DialogFooter>
        {current
          ? <DialogClose disabled={save.pending}>Cancel</DialogClose>
          : <Button type="button" variant="secondary" disabled={save.pending} onClick={back}>Back</Button>}
        <Button
          type="submit"
          loading={save.pending}
          disabled={!!stale.length || save.pending}
        >
          {current ? "Save changes" : "Create agent"}
        </Button>
      </DialogFooter>
    </form>
  )
}
