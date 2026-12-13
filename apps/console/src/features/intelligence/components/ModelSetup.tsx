import { connection, mode, profile, supports } from "@envoyos/protocol/AI"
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
  DialogTitle
} from "@envoyos/ui/dialog"
import { DropdownMenuItem } from "@envoyos/ui/dropdown-menu"
import { Input } from "@envoyos/ui/input"
import { Schema } from "effect"
import { Atom } from "effect/reactivity"
import { useState } from "react"
import { useScreen } from "../../../hooks/useScreen.ts"
import type { Entry } from "../../../lib/records.ts"
import { catalogAtom } from "../atoms/catalog.ts"
import { SetupMenu } from "./ProviderSetup.tsx"

/** @stability unstable */
export function ModelSetup({ row }: { row?: Entry }) {
  const [open, setOpen] = useState(false)
  const current = row && Schema.is(profile)(row) ? row : undefined
  return (
    <>
      {row
        ? (
          <SetupMenu row={row}>
            <DropdownMenuItem disabled={!current} onSelect={() => setOpen(true)}>Edit profile</DropdownMenuItem>
          </SetupMenu>
        )
        : <Button size="sm" onClick={() => setOpen(true)}>Add profile</Button>}
      {open && <ModelDialog current={current} close={() => setOpen(false)} />}
    </>
  )
}

function ModelDialog({ current, close }: { current: typeof profile.Type | undefined; close: () => void }) {
  const { operator, view } = useScreen()
  const command = operator.command("saveProfile")
  const { result, submit } = useMutation(command)
  const { result: connections } = useQuery(operator.list({ ...view, page: "providers", id: "", before: "" }))
  const choices = connections._tag === "Success" ? connections.value.filter(Schema.is(connection)) : []
  const [selected, select] = useState(
    current?.connection ?? current?.integration ?? (current?.provider === "ollama" ? "ollama" : "")
  )
  const [model, setModel] = useState(current?.model ?? "")
  const [error, setError] = useState("")
  const atom = catalogAtom(operator.preview)
  const { result: catalog } = useQuery({
    atom,
    registry: command.registry,
    app: "system",
    resource: "catalog",
    invalidate: () => command.registry.refresh(atom)
  })
  const provider = selected === "ollama"
    ? "ollama"
    : selected === current?.integration
    ? "anthropic"
    : choices.find((item) => item.id === selected)?.provider
  const options = catalog._tag === "Success" ? catalog.value.filter((item) => item.provider === provider) : []
  const same = current?.provider === provider && current?.model === model
  const rate = same && current?.pricing ? current.pricing : options.find((item) => item.model === model)
  const local = provider === "ollama"
  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (next || result.waiting) return
        if (result._tag === "Success") operator.list(view).invalidate()
        command.registry.set(command.atom, Atom.Reset)
        close()
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{current ? "Edit profile" : "Add profile"}</DialogTitle>
          <DialogDescription>
            {current
              ? "Changes apply to all applications using this profile."
              : "Choose a connection and model, then grant access to applications separately."}
          </DialogDescription>
        </DialogHeader>
        {result._tag === "Success" ?
          (
            <>
              <DialogBody role="status">Profile saved.</DialogBody>
              <DialogFooter>
                <DialogClose>Done</DialogClose>
              </DialogFooter>
            </>
          ) :
          (
            <form
              className="flex min-h-0 flex-col"
              onSubmit={(event) => {
                event.preventDefault()
                const form = new FormData(event.currentTarget)
                const price = (field: string) => Math.round(Number(form.get(field)) * 1e6)
                const config = {
                  ...current,
                  name: String(form.get("name")).trim(),
                  provider,
                  model: model.trim(),
                  connection: !local && selected !== current?.integration ? selected : undefined,
                  integration: selected === current?.integration ? selected : undefined,
                  apps: current?.apps ?? [],
                  aliases: current?.aliases ?? [],
                  privacy: current?.privacy ?? ["internal"],
                  enabled: form.has("enabled"),
                  streaming: form.has("streaming"),
                  tools: form.has("tools"),
                  modes: form.getAll("modes"),
                  context: Number(form.get("context")),
                  maxTokens: Number(form.get("maxTokens")),
                  timeoutMs: current?.timeoutMs ?? 120000,
                  concurrency: Number(form.get("concurrency")),
                  pricing: {
                    ...(same ? current?.pricing : {}),
                    revision: (current?.pricing?.revision ?? 0) + 1,
                    input: price("input"),
                    output: price("output"),
                    cached: form.get("cached") ? price("cached") : price("input")
                  }
                }
                const payload = Object.fromEntries(Object.entries(config).filter(([, value]) => value !== undefined))
                if (!Schema.is(profile)(payload) || !payload.modes.length || payload.maxTokens > payload.context) {
                  return setError("Check the profile name, model ID, capabilities and token limits.")
                }
                if (payload.roles?.some((item) => !supports(payload, item.app, item.role))) {
                  return setError(
                    "This configuration doesn’t support all assigned roles. Reassign them before changing capabilities."
                  )
                }
                setError("")
                submit({ key: crypto.randomUUID(), value: "", row: payload })
              }}
            >
              <DialogBody className="grid gap-4">
                <label className="grid min-w-0 gap-1.5">
                  Profile name<Input
                    name="name"
                    required
                    readOnly={!!current}
                    defaultValue={current?.name ?? ""}
                    placeholder="quick-replies"
                    maxLength={128}
                  />
                </label>
                <label className="grid min-w-0 gap-1.5">
                  Provider connection
                  <select
                    required
                    className="min-w-0 w-full rounded-md border border-hairline bg-bg px-2 py-2"
                    value={selected}
                    onChange={(event) => {
                      select(event.currentTarget.value)
                      setModel("")
                    }}
                  >
                    <option value="" disabled>Select a connection</option>
                    {choices.map((item) => (
                      <option key={item.id} value={item.id} disabled={!item.enabled}>
                        {item.name} · {item.provider}
                        {item.enabled ? "" : " (disabled)"}
                      </option>
                    ))}
                    {current?.integration && <option value={current.integration}>Anthropic integration</option>}
                    <option value="ollama">Ollama · Local</option>
                  </select>
                </label>
                {connections._tag === "Failure" && <p role="alert">Couldn’t load connections.</p>}
                {connections._tag === "Success" && !choices.length && (
                  <p className="text-xs text-fg-muted">Add a key in Providers to use a hosted model.</p>
                )}
                <label className="grid min-w-0 gap-1.5">
                  Model ID<Input
                    list="profile-models"
                    required
                    autoComplete="off"
                    value={model}
                    onChange={(event) => setModel(event.currentTarget.value)}
                    placeholder="Enter a model ID or choose a suggestion"
                  />
                </label>
                <datalist id="profile-models">
                  {options.map((item) => <option key={item.model} value={item.model} />)}
                </datalist>
                <fieldset key={selected + ":" + model + ":" + String(rate?.input)}>
                  <legend className="mb-1">USD per million tokens</legend>
                  <p className="mb-2 text-xs text-fg-muted">
                    {same && current?.pricing
                      ? "Saved rates"
                      : rate
                      ? "Suggested base rates from models.dev"
                      : "Enter your provider’s rates."} Leave cached input blank to use the input rate.
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {(["input", "output", "cached"] as const).map((field) => (
                      <label key={field} className="grid gap-1 text-xs capitalize text-fg-muted">
                        {field}
                        <Input
                          name={field}
                          type="number"
                          min={local || field === "cached" ? 0 : 0.000001}
                          step={0.000001}
                          required={field !== "cached"}
                          defaultValue={rate?.[field] !== undefined ? String(rate[field] / 1e6) : local ? "0" : ""}
                        />
                      </label>
                    ))}
                  </div>
                </fieldset>
                <div className="grid grid-cols-3 gap-2">
                  <label className="grid gap-1 text-xs text-fg-muted">
                    Context<Input
                      type="number"
                      name="context"
                      min={1}
                      required
                      defaultValue={String(current?.context ?? 96000)}
                    />
                  </label>
                  <label className="grid gap-1 text-xs text-fg-muted">
                    Max output<Input
                      type="number"
                      name="maxTokens"
                      min={1}
                      required
                      defaultValue={String(current?.maxTokens ?? 8000)}
                    />
                  </label>
                  <label className="grid gap-1 text-xs text-fg-muted">
                    Concurrency<Input
                      type="number"
                      name="concurrency"
                      min={1}
                      required
                      defaultValue={String(current?.concurrency ?? 2)}
                    />
                  </label>
                </div>
                <fieldset className="grid grid-cols-3 gap-2">
                  <legend className="mb-2">Capabilities</legend>
                  {mode.literals.filter((item) =>
                    provider === "openai" ||
                    (!(item === "image" || item === "transcription") &&
                      !(provider === "anthropic" && item === "embedding"))
                  ).map((item) => (
                    <label key={item} className="flex items-center gap-1.5 capitalize">
                      <input
                        type="checkbox"
                        name="modes"
                        value={item}
                        defaultChecked={current?.modes.includes(item) ?? item === "text"}
                      />
                      {item}
                    </label>
                  ))}
                  {(["streaming", "tools", "enabled"] as const).map((field) => (
                    <label key={field} className="flex items-center gap-1.5 capitalize">
                      <input type="checkbox" name={field} defaultChecked={current?.[field] ?? (field !== "tools")} />
                      {field}
                    </label>
                  ))}
                </fieldset>
                {error && <p role="alert">{error}</p>}
                {result._tag === "Failure" && (
                  <p role="alert">
                    Couldn’t save. Check for conflicting profile names, revisions or an expired owner session.
                  </p>
                )}
              </DialogBody>
              <DialogFooter>
                <DialogClose>Cancel</DialogClose>
                <Button type="submit" disabled={result.waiting || !provider}>
                  {result.waiting ? "Saving…" : "Save profile"}
                </Button>
              </DialogFooter>
            </form>
          )}
      </DialogContent>
    </Dialog>
  )
}
