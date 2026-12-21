/**
 * Review model access, tool destinations and per-run limits before activating a policy revision.
 * @stability unstable
 * @since 0.0.1
 */
import { configure, definition } from "@envoyos/protocol/Agents"
import { useMutation } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import { Checkbox } from "@envoyos/ui/checkbox"
import { DialogBody, DialogClose, DialogFooter } from "@envoyos/ui/dialog"
import { Input } from "@envoyos/ui/input"
import { ProviderMark } from "@envoyos/ui/provider-mark"
import { Textarea } from "@envoyos/ui/textarea"
import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"
import { useEffect, useState } from "react"

import { Choice } from "../../../components/Choice.tsx"
import { useSavedChange } from "../../../hooks/useSavedChange.ts"
import { useScreen } from "../../../hooks/useScreen.ts"
import { failureTag } from "../../../lib/failureMessage.ts"
import { type Entry, humanize } from "../../../lib/records.ts"
import { type Application, type Grant, modelChoices, sameGrant, toolsFor } from "../model/agentAccess.ts"
import { microdollars, money } from "../model/spend.ts"

type Props = {
  app: Application
  initial: typeof definition.Type | undefined
  current: Entry | undefined
  template: Application["templates"][number] | undefined
  models: ReadonlyArray<Entry>
  bindings: ReadonlyArray<Entry>
  close: () => void
  back: () => void
  saving: (pending: boolean) => void
}

/** @internal */
export function AgentForm({ app, template, current, initial, models, bindings, close, back, saving }: Props) {
  const { operator, href } = useScreen()
  const { result, submit } = useMutation(operator.command("saveAgent"))
  const [started, setStarted] = useState(false)
  const [error, setError] = useState("")
  const options = modelChoices(app, models)
  const [role, setRole] = useState(initial?.profile ?? "")
  const selected = options.find((item) => item.id === role)
  const [privacy, setPrivacy] = useState<string>(initial?.privacy ?? "")
  const [setup, setSetup] = useState<ReadonlyArray<string>>(initial?.setup ?? [])
  const [grants, setGrants] = useState<ReadonlyArray<Grant>>(initial?.grants ?? [])
  const tools = toolsFor(app, bindings)
  const stale = grants.filter((grant) => !tools.some((item) => sameGrant(grant, item.grant)))
  const missing = template?.operations?.filter((name) => !tools.some(({ grant }) => grant.operation === name))
  const form = useForm({
    defaultValues: {
      name: initial?.name ?? template?.name ?? "",
      instructions: initial?.instructions ?? template?.instructions ?? "",
      spend: String((initial?.maxCost ?? 50000) / 1000000),
      turns: String(initial?.maxTurns ?? 5),
      calls: String(initial?.maxTools || 4),
      tokens: String(initial?.maxTokens ?? 1024),
      seconds: String((initial?.timeout ?? 120000) / 1000)
    },
    onSubmit({ value }) {
      if (result.waiting || !selected || stale.length || !selected.privacy.some((level) => level === privacy)) return

      if (!Schema.is(definition.fields.name)(value.name.trim())) {
        return setError("Use up to 128 letters, numbers, dots, underscores or hyphens. Start with a letter or number.")
      }
      if (!value.instructions.trim()) return setError("Enter instructions for the agent.")
      if (!Schema.is(money)(value.spend) || !Schema.is(definition.fields.maxCost)(microdollars(value.spend))) {
        return setError("Enter a spend limit up to $1,000 with up to six decimal places.")
      }
      if (initial?.memory && privacy !== "private") {
        return setError("This agent uses memory and requires private input.")
      }

      const request = {
        app: app.id,
        ...(current && { previous: { id: current.id, revision: current.revision } }),
        definition: {
          skills: [],
          retention: 86400000,
          ...initial,
          name: value.name.trim(),
          instructions: value.instructions,
          profile: role,
          privacy,
          setup,
          grants,
          maxCost: microdollars(value.spend),
          maxTokens: Number(value.tokens),
          maxTurns: Number(value.turns),
          maxTools: grants.length || setup.length
            ? Number(value.calls)
            : initial && !initial.grants.length
            ? initial.maxTools
            : 0,
          timeout: Math.round(Number(value.seconds) * 1000)
        }
      }

      if (!Schema.is(configure)(request)) return setError("Check the run limits and select up to 32 tools.")

      setError("")
      setStarted(true)
      submit({ key: crypto.randomUUID(), value: "", row: request })
    }
  })

  useSavedChange(
    started && !result.waiting && result._tag === "Success",
    current ? "Agent updated" : "Agent created",
    close
  )
  useEffect(() => {
    saving(result.waiting)
  }, [saving, result.waiting])

  return (
    <form
      className="flex min-h-0 flex-col"
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <DialogBody className="grid grid-cols-1 gap-4 text-[13px]">
        <form.Field name="name">
          {(field) => (
            <label className="grid gap-1.5">
              Agent name<Input
                required
                maxLength={128}
                placeholder="inbox-digest"
                value={field.state.value}
                onChange={(event) => field.handleChange(event.currentTarget.value)}
              />
            </label>
          )}
        </form.Field>
        <form.Field name="instructions">
          {(field) => (
            <label className="grid gap-1.5">
              Instructions<Textarea
                required
                rows={3}
                maxLength={32768}
                placeholder="What should this agent do?"
                value={field.state.value}
                onChange={(event) => field.handleChange(event.currentTarget.value)}
              />
            </label>
          )}
        </form.Field>
        <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <Choice
            label="Model role"
            value={role}
            options={options.map(({ id, item }) => ({
              id,
              name: id === item.name ? item.name : humanize(id) + " / " + item.name,
              icon: <ProviderMark provider={item.provider} />
            }))}
            change={(id) => {
              const option = options.find((item) => item.id === id)!
              setRole(id)
              setPrivacy(
                option.privacy.find((level) => level === privacy) ??
                  option.privacy.find((level) => level === "internal") ?? option.privacy[0]!
              )
              form.setFieldValue(
                "tokens",
                String(Math.min(Number(form.getFieldValue("tokens")) || 1024, option.item.maxTokens))
              )
            }}
          />
          <Choice
            label="Input privacy"
            options={selected?.privacy.map((id) => ({ id, name: humanize(id) })) ?? []}
            value={privacy}
            change={setPrivacy}
          />
        </div>
        {app.setup?.map((slot) => (
          <label key={slot} className="flex items-center gap-2">
            <Checkbox
              checked={setup.includes(slot)}
              onCheckedChange={(on) => setSetup(on ? [...setup, slot] : setup.filter((name) => name !== slot))}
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
                    setGrants(on ? [...grants, grant] : grants.filter((item) => !sameGrant(item, grant)))}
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
          {!!stale.length && (
            <div className="text-xs text-warning-fg">
              Access changed for {stale.map((item) => item.operation).join(", ")}.{" "}
              <button
                type="button"
                className="underline"
                onClick={() => setGrants(grants.filter((item) => !stale.includes(item)))}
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
            : !tools.length && <p className="text-xs text-fg-muted">No connected tools for this app.</p>}
        </section>
        <section className="grid gap-3 border-t border-hairline pt-4">
          <h3 className="font-medium">Limits per run</h3>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <form.Field name="spend">
              {(field) => (
                <label className="grid gap-1.5">
                  Spend (USD)<Input
                    required
                    inputMode="decimal"
                    value={field.state.value}
                    onChange={(event) => field.handleChange(event.currentTarget.value)}
                  />
                </label>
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
                      <label className="grid gap-1.5">
                        {label}
                        <Input
                          required
                          type="number"
                          min={1}
                          max={max}
                          step={key === "seconds" ? 0.001 : 1}
                          value={field.state.value}
                          onChange={(event) => field.handleChange(event.currentTarget.value)}
                        />
                      </label>
                    )}
                  </form.Field>
                )
            )}
          </div>
        </section>
        {initial?.automaticTask && (
          <p className="wrap-anywhere text-xs text-warning-fg">Automatic task: {initial.automaticTask}</p>
        )}
        {(error || (started && result._tag === "Failure")) && (
          <p role="alert" className="text-xs text-danger">
            {error || (failureTag(result) === "Conflict"
              ? "The policy changed. Reopen it to review the latest revision."
              : "Couldn’t save. Check your sign-in and app permissions.")}
          </p>
        )}
      </DialogBody>
      <DialogFooter>
        {current
          ? <DialogClose disabled={result.waiting}>Cancel</DialogClose>
          : <Button type="button" variant="secondary" disabled={result.waiting} onClick={back}>Back</Button>}
        <Button
          type="submit"
          loading={result.waiting}
          disabled={!selected || !!stale.length || result.waiting ||
            !selected.privacy.some((level) => level === privacy)}
        >
          {current ? "Save changes" : "Create agent"}
        </Button>
      </DialogFooter>
    </form>
  )
}
