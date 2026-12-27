/**
 * What an agent does, which model it uses, what it may touch and what it may spend.
 * @stability unstable
 * @since 0.0.1
 */
import type { AgentSummary } from "@envoyos/api/Agents"
import type { Definition } from "@envoyos/protocol/Agents"
import type { Profile } from "@envoyos/protocol/ai/Profiles"
import { Button } from "@envoyos/ui/button"
import { Disclosure } from "@envoyos/ui/collapsible"
import { DialogBody, DialogClose, DialogFooter } from "@envoyos/ui/dialog"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { Input, InputAddon, InputGroup, InputGroupInput } from "@envoyos/ui/input"
import { ProviderMark } from "@envoyos/ui/provider-mark"
import { Textarea } from "@envoyos/ui/textarea"
import { useStore } from "@tanstack/react-form"
import { useEffect, useState } from "react"

import { Choice } from "../../../components/Choice.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import { humanize } from "../../../lib/humanize.ts"
import { useAgentForm } from "../hooks/useAgentForm.ts"
import {
  type AgentBinding,
  type Application,
  defaultPrivacy,
  modelChoices,
  operationsFor,
  sameGrant,
  toolsFor
} from "../model/agentAccess.ts"
import { modelTitle } from "../model/defaultModels.ts"
import { AgentOptions } from "./AgentOptions.tsx"
import { AgentTools } from "./AgentTools.tsx"

interface AgentFormProps {
  readonly app: Application
  readonly initial: typeof Definition.Type | undefined
  readonly current: typeof AgentSummary.Type | undefined
  readonly template: Application["templates"][number] | undefined
  readonly models: ReadonlyArray<typeof Profile.Type>
  readonly bindings: ReadonlyArray<AgentBinding>
  readonly close: () => void
  readonly back: () => void
  readonly saving: (pending: boolean) => void
}

// The fields under "More options". An error in one of them opens the section.
const optional = ["privacy", "turns", "calls", "tokens", "seconds"] as const

/**
 * Creates or edits an agent of `app`.
 * @internal
 */
export function AgentForm({ app, template, current, initial, models, bindings, close, back, saving }: AgentFormProps) {
  const { href } = useScreen()
  const choices = modelChoices(app, models)
  const { form, save } = useAgentForm({ app, current, initial, template, choices, done: close })
  const [expanded, expand] = useState(false)

  const tools = toolsFor(app, bindings)
  const provided = operationsFor(app)

  const role = useStore(form.store, (state) => state.values.profile)
  const grants = useStore(form.store, (state) => state.values.grants)
  const selected = choices.find((item) => item.id === role)
  const stale = grants.filter((grant) => ![...tools, ...provided].some((item) => sameGrant(grant, item.grant)))
  const hidden = useStore(
    form.store,
    (state) => state.submissionAttempts > 0 && optional.some((name) => (state.fieldMeta[name]?.errors.length ?? 0) > 0)
  )

  useEffect(() => {
    if (hidden) expand(true)
  }, [hidden])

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
              <FieldLabel>Name</FieldLabel>
              <Input
                maxLength={128}
                placeholder="Inbox digest"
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
              <FieldLabel>What should it do?</FieldLabel>
              <Textarea
                rows={2}
                maxLength={32768}
                placeholder="Group my unread mail by sender and flag deadlines."
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.currentTarget.value)}
              />
              {fieldError(field.state.meta) && <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>}
            </Field>
          )}
        </form.Field>
        {!choices.length && (
          <p className="text-xs text-warning-fg">
            {app.name} has no model an agent can use.{" "}
            <a className="underline" href={href("ai-access") + "&app=" + encodeURIComponent(app.id)}>Choose one</a>
          </p>
        )}
        <div className="grid items-start gap-3 sm:grid-cols-2">
          <form.Field name="profile">
            {(field) => (
              <Choice
                label="Model"
                value={field.state.value}
                options={choices.map(({ id, item }) => ({
                  id,
                  name: modelTitle(item.name) + (id === item.name ? "" : ", for " + humanize(id).toLowerCase()),
                  icon: (
                    <span className="grid size-4 shrink-0 place-items-center [&>*]:size-4">
                      <ProviderMark provider={item.provider} />
                    </span>
                  )
                }))}
                change={(id) => {
                  const choice = choices.find((item) => item.id === id)
                  if (!choice) return

                  field.handleChange(id)
                  form.setFieldValue("privacy", defaultPrivacy(choice, form.getFieldValue("privacy")))
                  form.setFieldValue(
                    "tokens",
                    String(Math.min(Number(form.getFieldValue("tokens")) || 1024, choice.item.maxTokens))
                  )
                }}
                error={fieldError(field.state.meta)}
              />
            )}
          </form.Field>
          <form.Field name="spend">
            {(field) => (
              <Field invalid={!!fieldError(field.state.meta)}>
                <FieldLabel>Most per run</FieldLabel>
                <InputGroup>
                  <InputAddon>$</InputAddon>
                  <InputGroupInput
                    className="tabular-nums"
                    inputMode="decimal"
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.currentTarget.value)}
                  />
                </InputGroup>
                {fieldError(field.state.meta) && <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>}
              </Field>
            )}
          </form.Field>
        </div>
        <AgentTools
          app={app}
          tools={tools}
          provided={provided}
          suggested={template?.operations ?? []}
          grants={grants}
          stale={stale}
          change={(next) => form.setFieldValue("grants", [...next])}
        />
        <Disclosure label="More options" open={expanded} onOpenChange={expand}>
          <AgentOptions form={form} app={app} choice={selected} />
        </Disclosure>
        {initial?.automaticTask && (
          <p className="text-xs wrap-anywhere text-fg-muted">It also runs by itself to: {initial.automaticTask}</p>
        )}
        {save.message() && (
          <p role="alert" className="text-danger-fg">
            {save.message({ Conflict: "Someone else changed this agent. Close this and open it again." })}
          </p>
        )}
      </DialogBody>
      <DialogFooter>
        {current
          ? <DialogClose size="md" disabled={save.pending}>Cancel</DialogClose>
          : <Button type="button" variant="secondary" disabled={save.pending} onClick={back}>Back</Button>}
        <Button type="submit" loading={save.pending} disabled={!!stale.length || save.pending}>
          {current ? "Save" : "Create agent"}
        </Button>
      </DialogFooter>
    </form>
  )
}
