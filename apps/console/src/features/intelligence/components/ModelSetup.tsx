import { catalogModel } from "@envoyos/protocol/ai/Catalog"
import { connection } from "@envoyos/protocol/ai/Connections"
import { embeddingDimension, mode, privacy, profile, supports } from "@envoyos/protocol/ai/Profiles"
import { useMutation, useQuery } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import { Checkbox } from "@envoyos/ui/checkbox"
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
import { Boxes, PlusIcon } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { NativeSelect } from "@envoyos/ui/native-select"
import { Switch } from "@envoyos/ui/switch"
import { Schema } from "effect"
import { Atom } from "effect/reactivity"
import { useState } from "react"
import { useSavedChange } from "../../../hooks/useSavedChange.ts"
import { useScreen } from "../../../hooks/useScreen.ts"
import type { Entry } from "../../../lib/records.ts"
import { catalogAtom, localModelsAtom } from "../atoms/catalog.ts"
import { ModelPicker, ProviderPicker } from "./ModelPicker.tsx"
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
        : (
          <Button size="sm" onClick={() => setOpen(true)}>
            <PlusIcon size={14} />Add profile
          </Button>
        )}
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
  const [chosen, setModel] = useState(current?.model ?? "")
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
    : connections._tag === "Initial" && current?.connection === selected
    ? current.provider
    : choices.find((item) => item.id === selected)?.provider
  const local = provider === "ollama"
  const custom = provider === "compatible"
  const inventory = localModelsAtom(local ? (operator.preview ? "preview" : "live") : "idle")
  const { result: installed } = useQuery({
    atom: inventory,
    registry: command.registry,
    app: "system",
    resource: "localModels",
    invalidate: () => command.registry.refresh(inventory)
  })
  const entries = catalog._tag === "Success" ? catalog.value : []
  const options = local
    ? (installed._tag === "Success" ? installed.value : [])
    : entries.filter((item) => item.provider === provider).map((item) => item.model)
  const model = chosen || (custom ? "" : options[0] ?? "")
  const same = current?.provider === provider && current?.model === model
  const entry = provider ? catalogModel(entries, provider, model.trim()) : undefined
  const available = local || !!entry || !!(same && current?.pricing)
  const source = local ? installed : catalog
  const loadingProvider = connections._tag === "Initial"
  const loadingModel = loadingProvider || !!provider && !custom && source._tag === "Initial"
  const placeholder = !provider
    ? "Choose a connection first"
    : source._tag === "Failure"
    ? "Models unavailable"
    : "No models found"
  const context = same ? current.context : Math.min(entry?.context ?? 96000, 96000)
  const output = same ? current.maxTokens : Math.min(entry?.maxTokens ?? 8000, 8000, context)
  // The capability boxes reset when the model changes, so the vector size follows the box for the current model.
  const modesKey = "modes:" + (custom ? selected : selected + model)
  const [embedding, setEmbedding] = useState({ key: modesKey, checked: !!same && current.modes.includes("embedding") })
  const embeddingChecked = embedding.key === modesKey
    ? embedding.checked
    : !!same && current.modes.includes("embedding")

  function dismiss() {
    command.registry.set(command.atom, Atom.Reset)
    close()
  }
  useSavedChange(result._tag === "Success" && !result.waiting, "Profile saved", dismiss)
  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next && !result.waiting) dismiss()
      }}
    >
      <DialogContent showClose={!result.waiting} className="sm:w-[560px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Boxes size={16} className="text-icon" />
            {current ? "Edit profile" : "Add profile"}
          </DialogTitle>
          <DialogDescription>
            {current
              ? "Changes apply to all applications using this profile."
              : "Choose a model. Assign it to apps in Model access."}
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            if (loadingModel) return
            const form = new FormData(event.currentTarget)
            if (!available && form.has("enabled")) {
              return setError("This model has no verified rate. Save it disabled or choose a catalog model.")
            }
            const config = {
              ...current,
              name: String(form.get("name")).trim(),
              provider,
              model: model.trim(),
              connection: !local && selected !== current?.integration ? selected : undefined,
              integration: selected === current?.integration ? selected : undefined,
              apps: current?.apps ?? [],
              aliases: current?.aliases ?? [],
              privacy: form.getAll("privacy"),
              enabled: form.has("enabled"),
              streaming: form.has("streaming"),
              tools: form.has("tools"),
              modes: form.getAll("modes"),
              context: Number(form.get("context")),
              maxTokens: Number(form.get("maxTokens")),
              timeoutMs: current?.timeoutMs ?? 120000,
              concurrency: Number(form.get("concurrency")),
              pricing: same && !entry ? current.pricing : undefined,
              dimension: form.getAll("modes").includes("embedding") && form.get("dimension")
                ? Number(form.get("dimension"))
                : undefined
            }
            if (config.modes.includes("embedding") && config.dimension === undefined) {
              return setError("Choose the vector size the model returns.")
            }
            const payload = Object.fromEntries(Object.entries(config).filter(([, value]) => value !== undefined))
            if (
              !Schema.is(profile)(payload) || !payload.privacy.length || !payload.modes.length ||
              payload.maxTokens > payload.context
            ) {
              return setError("Check the profile name, model ID, capabilities, input classes and token limits.")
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
          <DialogBody className="grid grid-cols-1 gap-4 text-[13px]">
            <div className="grid gap-3 sm:grid-cols-[2fr_3fr]">
              <label className="grid min-w-0 gap-1.5">
                Profile name<Input
                  name="name"
                  required
                  readOnly={!!current}
                  tabIndex={current ? -1 : 0}
                  className="read-only:text-fg-muted"
                  defaultValue={current?.name ?? ""}
                  placeholder="quick-replies"
                  maxLength={128}
                />
              </label>
              <ProviderPicker
                label="Provider connection"
                loading={loadingProvider}
                value={selected}
                change={(id) => {
                  if (id !== selected) {
                    select(id)
                    setModel("")
                  }
                }}
                options={[
                  ...choices,
                  ...(current?.integration
                    ? [{
                      id: current.integration,
                      name: "Anthropic integration",
                      provider: "anthropic",
                      enabled: true
                    }]
                    : []),
                  { id: "ollama", provider: "ollama", name: "Ollama (local)", enabled: true }
                ]}
              />
            </div>
            {connections._tag === "Failure" && <p role="alert">Couldn’t load connections.</p>}
            {connections._tag === "Success" && !choices.length && (
              <p className="text-xs text-fg-muted">Add a key in Providers to use a hosted model.</p>
            )}
            {custom
              ? (
                <label className="grid gap-1.5">
                  Model ID<Input
                    required
                    value={chosen}
                    onChange={(event) => setModel(event.currentTarget.value)}
                    placeholder="Enter your endpoint’s model ID"
                  />
                </label>
              )
              : (
                <ModelPicker
                  loading={loadingModel}
                  value={model}
                  options={options}
                  change={setModel}
                  placeholder={placeholder}
                />
              )}
            {provider && !custom && source._tag === "Failure" && (
              <p role="alert" className="text-xs text-danger">
                Couldn’t load models. Check the connection and try again.
              </p>
            )}
            {custom && chosen && !available && !source.waiting && (
              <p className="text-xs text-fg-muted">Save this model as disabled until the provider recognizes it.</p>
            )}
            <div key={custom ? selected : selected + model} className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <label className="grid min-w-0 gap-1 text-xs text-fg-muted">
                Context<Input
                  type="number"
                  name="context"
                  min={1}
                  required
                  defaultValue={String(context)}
                />
              </label>
              <label className="grid min-w-0 gap-1 text-xs text-fg-muted">
                Max output<Input
                  type="number"
                  name="maxTokens"
                  min={1}
                  required
                  defaultValue={String(output)}
                />
              </label>
              <label className="grid min-w-0 gap-1 text-xs text-fg-muted">
                Concurrency<Input
                  type="number"
                  name="concurrency"
                  min={1}
                  required
                  defaultValue={String(current?.concurrency ?? 2)}
                />
              </label>
            </div>
            <fieldset
              key={modesKey}
              className="flex min-w-0 flex-wrap gap-1.5 [&>label]:grow [&>label]:basis-[45%] sm:[&>label]:basis-[30%]"
            >
              <legend className="mb-2">Capabilities</legend>
              {mode.literals.filter((item) =>
                provider === "openai" ||
                (!(item === "image" || item === "transcription") &&
                  !(provider === "anthropic" && item === "embedding"))
              ).map((item) => (
                <label
                  key={item}
                  className="flex cursor-pointer items-center gap-2 rounded-md border border-hairline px-2 py-2 text-xs capitalize hover:bg-hover has-[[data-checked]]:border-accent-solid/35 has-[[data-checked]]:bg-accent-solid/10"
                >
                  <Checkbox
                    name="modes"
                    value={item}
                    onCheckedChange={(checked) => {
                      if (item === "embedding") setEmbedding({ key: modesKey, checked: checked === true })
                    }}
                    defaultChecked={same
                      ? current.modes.includes(item)
                      : item === "text" || item === "structured" && !!entry?.structured ||
                        item === "vision" && !!entry?.vision}
                  />
                  {item}
                </label>
              ))}
              {(["streaming", "tools"] as const).map((field) => (
                <label
                  key={field}
                  className="flex cursor-pointer items-center gap-2 rounded-md border border-hairline px-2 py-2 text-xs capitalize hover:bg-hover has-[[data-checked]]:border-accent-solid/35 has-[[data-checked]]:bg-accent-solid/10"
                >
                  <Checkbox
                    name={field}
                    defaultChecked={same ? current[field] ?? false : field === "streaming" || !!entry?.tools}
                  />
                  {field}
                </label>
              ))}
            </fieldset>
            {embeddingChecked && (
              <label className="grid gap-1.5">
                Vector size<NativeSelect name="dimension" required defaultValue={String(current?.dimension ?? "")}>
                  <option value="" disabled>Choose a size</option>
                  {embeddingDimension.literals.map((size) => (
                    <option key={size} value={size}>{size.toLocaleString()} dimensions</option>
                  ))}
                </NativeSelect>
                <span className="text-xs text-fg-muted">
                  Use the size the model returns. Search accepts 384, 768, 1,024 or 1,536.
                </span>
              </label>
            )}
            <fieldset className="flex flex-wrap gap-1.5">
              <legend className="mb-2">Allowed input classes</legend>
              {privacy.literals.map((item) => (
                <label
                  key={item}
                  className="flex cursor-pointer items-center gap-2 rounded-md border border-hairline px-2 py-2 text-xs capitalize hover:bg-hover has-[[data-checked]]:border-accent-solid/35 has-[[data-checked]]:bg-accent-solid/10"
                >
                  <Checkbox
                    name="privacy"
                    value={item}
                    defaultChecked={current ? current.privacy.includes(item) : item === "internal"}
                  />
                  {item}
                </label>
              ))}
            </fieldset>
            <label className="flex items-center justify-between gap-3 border-t border-hairline pt-3">
              <span>Enable profile</span>
              <Switch name="enabled" defaultChecked={current?.enabled ?? true} />
            </label>
            {error && <p role="alert">{error}</p>}
            {result._tag === "Failure" && (
              <p role="alert">
                Couldn’t save. Check for conflicting profile names, revisions or an expired owner session.
              </p>
            )}
          </DialogBody>
          <DialogFooter className="flex-row justify-end border-t border-hairline pt-3 pb-4 max-sm:[&_button]:h-9">
            <DialogClose size="md">Cancel</DialogClose>
            <Button
              type="submit"
              loading={result.waiting}
              disabled={result.waiting || loadingModel || !provider || !model.trim()}
            >
              Save profile
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
