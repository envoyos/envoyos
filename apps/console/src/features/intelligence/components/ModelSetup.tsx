/**
 * The key stays in an uncontrolled password field until submission.
 * @stability unstable
 * @since 0.0.1
 */
import { installation, type profile } from "@envoyos/protocol/AI"
import { useMutation, useQuery } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from "@envoyos/ui/dialog"
import { Input } from "@envoyos/ui/input"
import { useForm } from "@tanstack/react-form"
import { Redacted, Schema } from "effect"
import { Atom } from "effect/reactivity"
import { useRef, useState } from "react"
import { catalogAtom } from "../atoms/catalog.ts"

import { ProviderMark } from "@envoyos/ui/provider-mark"
import { useScreen } from "../../../hooks/useScreen.ts"

const roles = ["tide-draft", "tide-small"] as const

/**
 * Replace both Tide bindings in one owner-authorized transaction.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ModelSetup() {
  const { operator, view, rows } = useScreen()
  const command = operator.command("installModels")
  const { result, submit } = useMutation(command)
  const key = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [invalid, setInvalid] = useState(false)
  const preview = operator.preview
  const atom = catalogAtom(preview)
  const { result: catalog } = useQuery({
    atom,
    registry: command.registry,
    app: "system",
    resource: "catalog",
    invalidate: () => command.registry.refresh(atom)
  })
  const existing = roles.map((role) => rows.find((row) => row.name === role))
  const [provider, setProvider] = useState<"anthropic" | "openai">(
    existing[0]?.provider === "openai" ? "openai" : "anthropic"
  )
  const options = catalog._tag === "Success" ? catalog.value.filter((item) => item.provider === provider) : []
  const priceOf = (model: string) => options.find((item) => item.model === model.trim())
  const defaults = (source: typeof provider) => roles.map((role, index) => {
    const current = existing[index]?.provider === source ? existing[index] : undefined
    const price = current?.pricing as { input: number; output: number } | undefined

    return {
      model: String(
        current?.model ??
          (source === "anthropic"
            ? role === "tide-draft" ? "claude-sonnet-5-5" : "claude-haiku-5-5"
            : role === "tide-draft"
            ? "gpt-5.3-codex"
            : "gpt-5.4-mini")
      ),
      manual: false,
      input: price ? String(price.input / 1e6) : "",
      output: price ? String(price.output / 1e6) : ""
    }
  })
  const form = useForm({
    defaultValues: { models: defaults(provider) },
    onSubmit: ({ value }) => {
      const secret = preview ? "preview" : key.current?.value.trim()
      if (!secret) return setInvalid(true)

      const profiles = value.models.map((item, index) => {
        const previous = existing[index]
        const revision = previous?.revision
        const model = item.model.trim()
        const rate = item.manual ? undefined : priceOf(model)
        const pricing = previous?.model === model && previous.provider === provider
          ? previous.pricing as typeof profile.Type["pricing"] :
          undefined

        return {
          name: roles[index],
          provider,
          model,
          apps: index === 1 ? ["tide", "system"] : ["tide"],
          aliases: index === 1 ? ["console-filter"] : [],
          enabled: true,
          modes: ["text", "structured", "vision"],
          privacy: ["internal"],
          streaming: true,
          tools: true,
          context: 96000,
          maxTokens: index === 0 ? 8000 : 2000,
          timeoutMs: 120000,
          concurrency: 2,
          ...(typeof revision === "number" ? { revision } : {}),
          pricing: {
            ...pricing,
            revision: (pricing?.revision ?? 0) + 1,
            input: rate?.input ?? Math.round(Number(item.input) * 1e6),
            output: rate?.output ?? Math.round(Number(item.output) * 1e6),
            ...(rate ? { cached: rate.cached ?? rate.input } : {})
          }
        }
      })
      const payload = { secret: { provider, key: Redacted.make(secret) }, profiles }

      if (!Schema.is(installation)(payload) || profiles.some((item) => !item.pricing.input || !item.pricing.output)) {
        return setInvalid(true)
      }

      if (key.current) key.current.value = ""
      setInvalid(false)
      submit({ key: crypto.randomUUID(), row: payload, value: "" })
    }
  })

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (result.waiting) return
        if (!next && result._tag === "Success") operator.list(view).invalidate()
        command.registry.set(command.atom, Atom.Reset)
        form.reset({ models: defaults(provider) })
        setInvalid(false)
        setOpen(next)
      }}
    >
      <DialogTrigger size="sm">Configure Tide</DialogTrigger>
      <DialogContent showClose={!result.waiting}>
        <DialogHeader>
          <DialogTitle>Tide models</DialogTitle>
          <DialogDescription>
            Both models use one API key stored in the vault. The sorting model also powers Console AI filters.
          </DialogDescription>
        </DialogHeader>
        {result._tag === "Success" && !result.waiting ?
          (
            <>
              <DialogBody>
                Both model profiles are saved. Tide uses them on the next request when AI is enabled.
              </DialogBody>
              <DialogFooter>
                <DialogClose>Done</DialogClose>
              </DialogFooter>
            </>
          ) :
          (
            <form
              onSubmit={(event) => {
                event.preventDefault()
                void form.handleSubmit()
              }}
            >
              <DialogBody className="grid gap-4 text-sm">
                <div className="flex gap-2">
                  {(["anthropic", "openai"] as const).map((source) => (
                    <button
                      key={source}
                      type="button"
                      aria-pressed={provider === source}
                      className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-hairline py-2 hover:bg-hover aria-pressed:border-accent-solid aria-pressed:bg-selected"
                      onClick={() => {
                        if (provider === source) {
                          return
                        }
                        if (key.current) {
                          key.current.value = ""
                        }
                        setProvider(source)
                        form.reset({ models: defaults(source) })
                      }}
                    >
                      <ProviderMark provider={source} />
                      {source === "anthropic" ? "Anthropic" : "OpenAI"}
                    </button>
                  ))}
                </div>
                <label className="grid gap-1.5">
                  API key<Input
                    ref={key}
                    type="password"
                    readOnly={preview}
                    required={!preview}
                    maxLength={4096}
                    autoComplete="off"
                    spellCheck={false}
                    placeholder={preview
                      ? "••••••••••••"
                      : provider === "anthropic"
                      ? "Anthropic API key"
                      : "OpenAI API key"}
                  />
                </label>
                {provider === "openai" && (
                  <p className="text-xs text-fg-muted">
                    Use Responses API models with tools, images and structured output. A Codex login cannot serve as an
                    API key.
                  </p>
                )}
                <p className="text-xs text-fg-muted">
                  {preview
                    ? "Base rates"
                    : catalog._tag === "Initial"
                    ? "Loading models.dev prices…"
                    : catalog._tag === "Failure"
                    ? "Catalog unavailable. Enter custom prices or use the saved rates."
                    : "Base rates from models.dev"} in USD per million tokens. Saving updates both profiles.
                </p>
                <datalist id="tide-models">
                  {options.map((entry) => <option key={entry.model} value={entry.model} />)}
                </datalist>
                {roles.map((role, i) => (
                  <fieldset key={role} className="min-w-0 space-y-2">
                    <legend className="font-medium">
                      {i === 0 ? "Ask and drafts" : "Summaries, tagging and Console filters"}
                    </legend>
                    <form.Field name={`models[${i}].model`}>
                      {(field) => (
                        <Input
                          aria-label={i === 0 ? "Writing model" : "Sorting model"}
                          required
                          list="tide-models"
                          autoComplete="off"
                          value={field.state.value}
                          onChange={(event) => {
                            const model = event.currentTarget.value
                            const saved = defaults(provider)[i]!
                            form.setFieldValue(
                              `models[${i}]`,
                              model === saved.model ? saved : { model, input: "", output: "", manual: false }
                            )
                            setInvalid(false)
                          }}
                        />
                      )}
                    </form.Field>
                    <form.Subscribe selector={(state) => state.values.models[i]!}>
                      {(item) => {
                        const rate = priceOf(item.model)
                        return (
                          <>
                            {rate && (
                              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-fg-muted">
                                <span>
                                  Input ${(rate.input / 1e6).toString()} &nbsp; Output ${(rate.output / 1e6).toString()}
                                  {" "}
                                  {rate.cached !== undefined ? "  Cached $" + rate.cached / 1e6 : ""}
                                </span>
                                <button
                                  type="button"
                                  className="font-medium text-fg hover:underline"
                                  onClick={() => {
                                    form.setFieldValue(`models[${i}]`, {
                                      ...item,
                                      manual: !item.manual,
                                      input: String(rate.input / 1e6),
                                      output: String(rate.output / 1e6)
                                    })
                                  }}
                                >
                                  {item.manual ? "Use catalog" : "Override"}
                                </button>
                              </div>
                            )}
                            {(!rate || item.manual) && catalog._tag !== "Initial" && (
                              <div className="grid grid-cols-2 gap-2">
                                {(["input", "output"] as const).map((name) => (
                                  <form.Field key={name} name={`models[${i}].${name}`}>
                                    {(field) => (
                                      <label className="grid gap-1 text-xs capitalize text-fg-muted">
                                        {name}
                                        <Input
                                          required
                                          type="number"
                                          min={0.000001}
                                          step="any"
                                          value={field.state.value}
                                          onChange={(event) => field.handleChange(event.currentTarget.value)}
                                        />
                                      </label>
                                    )}
                                  </form.Field>
                                ))}
                              </div>
                            )}
                          </>
                        )
                      }}
                    </form.Subscribe>
                  </fieldset>
                ))}
                {invalid && <p role="alert">Check both model IDs and enter positive prices.</p>}
                {result._tag === "Failure" && (
                  <p role="alert">Couldn’t save. Refresh your owner session and check for newer revisions.</p>
                )}
              </DialogBody>
              <DialogFooter>
                <DialogClose>Cancel</DialogClose>
                <Button type="submit" disabled={result.waiting || catalog._tag === "Initial"}>
                  {result.waiting ? "Saving…" : "Save profiles"}
                </Button>
              </DialogFooter>
            </form>
          )}
      </DialogContent>
    </Dialog>
  )
}
