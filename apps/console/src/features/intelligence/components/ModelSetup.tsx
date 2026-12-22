/**
 * Add and edit model profiles.
 * @stability unstable
 * @since 0.0.1
 */
import { type catalogEntry, catalogModel } from "@envoyos/protocol/ai/Catalog"
import { embeddingDimension, mode, privacy, type profile, type providers } from "@envoyos/protocol/ai/Profiles"
import { useAtomValue } from "@envoyos/react/Runtime"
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
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { useFormat } from "@envoyos/ui/format-provider"
import { Boxes, PlusIcon } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { NativeSelect } from "@envoyos/ui/native-select"
import { Switch } from "@envoyos/ui/switch"
import { useForm, useStore } from "@tanstack/react-form"
import { Exit, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useEffect, useMemo, useState } from "react"

import { RowMenu } from "../../../components/RowMenu.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage } from "../../../lib/failureMessage.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import { catalogAtom, localModelsAtom } from "../atoms/catalog.ts"
import { saveProfile } from "../atoms/profiles.ts"
import { providersAtom } from "../atoms/providers.ts"
import { modelProfileForm, type ModelProfileValues } from "../model/modelProfileForm.ts"
import { ModelPicker, ProviderPicker } from "./ModelPicker.tsx"

type Profile = typeof profile.Type

type Values = typeof ModelProfileValues.Encoded

const choiceClass =
  "flex cursor-pointer items-center gap-2 rounded-md border border-hairline px-2 py-2 text-xs capitalize hover:bg-hover has-[[data-checked]]:border-accent-solid/35 has-[[data-checked]]:bg-accent-solid/10"

/**
 * The "Add profile" button, or the row menu that edits `profile`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ModelSetup({ profile }: { profile?: Profile | undefined }) {
  const [open, setOpen] = useState(false)

  return (
    <>
      {profile
        ? (
          <RowMenu label={profile.name}>
            <DropdownMenuItem onSelect={() => setOpen(true)}>Edit profile</DropdownMenuItem>
          </RowMenu>
        )
        : (
          <Button size="sm" onClick={() => setOpen(true)}>
            <PlusIcon size={14} />Add profile
          </Button>
        )}
      {open && <ModelDialog current={profile} close={() => setOpen(false)} />}
    </>
  )
}

// Capability defaults follow the chosen model: its catalog entry, or the saved profile when the model is unchanged.
function capabilities(
  current: Profile | undefined,
  same: boolean,
  entry: typeof catalogEntry.Type | undefined
): Pick<Values, "context" | "maxTokens" | "modes" | "streaming" | "tools"> {
  if (same && current) {
    return {
      context: String(current.context),
      maxTokens: String(current.maxTokens),
      modes: current.modes,
      streaming: current.streaming,
      tools: current.tools ?? false
    }
  }

  const context = Math.min(entry?.context ?? 96000, 96000)

  return {
    context: String(context),
    maxTokens: String(Math.min(entry?.maxTokens ?? 8000, 8000, context)),
    modes: mode.literals.filter((item) =>
      item === "text" || item === "structured" && !!entry?.structured || item === "vision" && !!entry?.vision
    ),
    streaming: true,
    tools: !!entry?.tools
  }
}

function ModelDialog({ current, close }: { current: Profile | undefined; close: () => void }) {
  const { notify } = useScreen()
  const format = useFormat()
  const save = useWrite(saveProfile(current?.name ?? ""))
  const connections = useAtomValue(providersAtom)
  const catalog = useAtomValue(catalogAtom)

  const choices = AsyncResult.isSuccess(connections) ? connections.value : []
  const [selected, select] = useState(
    current?.connection ?? current?.integration ?? (current?.provider === "ollama" ? "ollama" : "")
  )
  const provider: typeof providers.Type | undefined = selected === "ollama"
    ? "ollama"
    : selected === current?.integration
    ? "anthropic"
    : AsyncResult.isInitial(connections) && current?.connection === selected
    ? current.provider
    : choices.find((item) => item.id === selected)?.provider
  const local = provider === "ollama"
  const custom = provider === "compatible"
  const installed = useAtomValue(localModelsAtom(local))

  const entries = AsyncResult.isSuccess(catalog) ? catalog.value : []
  const options = local
    ? (AsyncResult.isSuccess(installed) ? installed.value : [])
    : entries.filter((item) => item.provider === provider).map((item) => item.model)

  const sourceFailed = local ? AsyncResult.isFailure(installed) : AsyncResult.isFailure(catalog)
  const loadingProvider = AsyncResult.isInitial(connections)
  const loadingModel = loadingProvider ||
    !!provider && !custom && (local ? AsyncResult.isInitial(installed) : AsyncResult.isInitial(catalog))
  const placeholder = !provider
    ? "Choose a connection first"
    : sourceFailed
    ? "Models unavailable"
    : "No models found"

  const entryFor = (model: string) => provider ? catalogModel(entries, provider, model.trim()) : undefined
  const sameAs = (model: string) => current?.provider === provider && current?.model === model

  const [model, setModel] = useState(current?.model ?? "")
  // The connection lives outside the form, so its error shows once the owner tries to save.
  const [attempted, attempt] = useState(false)

  const chosen = model || (custom ? "" : options[0] ?? "")
  const entry = entryFor(chosen)
  const same = sameAs(chosen)
  const rated = local || !!entry || !!(same && current?.pricing)
  const schema = useMemo(
    () =>
      modelProfileForm({
        current,
        provider: provider ?? "ollama",
        connection: !local && selected !== current?.integration ? selected : undefined,
        integration: selected === current?.integration ? selected : undefined,
        pricing: same && !entry ? current?.pricing : undefined,
        rated
      }),
    [current, provider, local, selected, same, entry, rated]
  )

  const defaultValues: Values = {
    name: current?.name ?? "",
    model: chosen,
    concurrency: String(current?.concurrency ?? 2),
    privacy: current ? current.privacy : ["internal"],
    enabled: current?.enabled ?? true,
    dimension: current?.dimension === undefined ? "" : String(current.dimension),
    ...capabilities(current, same, entry)
  }

  const form = useForm({
    defaultValues,
    validators: { onChange: Schema.toStandardSchemaV1(schema) },
    onSubmit: ({ value }) =>
      save.submit(Schema.decodeSync(schema)(value)).then((exit) => {
        if (Exit.isFailure(exit)) return

        notify("Profile saved")
        close()
      })
  })

  function choose(next: string) {
    setModel(next)
    form.setFieldValue("model", next)

    const defaults = capabilities(current, sameAs(next), entryFor(next))
    form.setFieldValue("context", defaults.context)
    form.setFieldValue("maxTokens", defaults.maxTokens)
    form.setFieldValue("modes", defaults.modes)
    form.setFieldValue("streaming", defaults.streaming)
    form.setFieldValue("tools", defaults.tools)
  }

  // Until the owner picks one, the first model of the connection stands selected, so the form holds it too.
  useEffect(() => {
    if (!model && chosen) choose(chosen)
  }, [model, chosen])

  const modes = useStore(form.store, (state) => state.values.modes)

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next && !save.pending) close()
      }}
    >
      <DialogContent showClose={!save.pending} className="sm:w-[560px]">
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
          noValidate
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            attempt(true)

            if (!loadingModel && provider) void form.handleSubmit()
          }}
        >
          <DialogBody className="grid grid-cols-1 gap-4 text-[13px]">
            <div className="grid gap-3 sm:grid-cols-[2fr_3fr]">
              <form.Field name="name">
                {(field) => (
                  <Field className="min-w-0" invalid={!!fieldError(field.state.meta)}>
                    <FieldLabel>Profile name</FieldLabel>
                    <Input
                      readOnly={!!current}
                      tabIndex={current ? -1 : 0}
                      className="read-only:text-fg-muted"
                      placeholder="e.g. quick-replies"
                      maxLength={128}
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
              <ProviderPicker
                label="Provider connection"
                loading={loadingProvider}
                value={selected}
                change={(id) => {
                  if (id === selected) return

                  select(id)
                  choose("")
                }}
                options={[
                  ...choices,
                  ...(current?.integration
                    ? [{ id: current.integration, name: "Anthropic integration", provider: "anthropic", enabled: true }]
                    : []),
                  { id: "ollama", provider: "ollama", name: "Ollama (local)", enabled: true }
                ]}
              />
              {attempted && !provider && (
                <p role="alert" className="text-xs font-medium text-danger-fg sm:col-start-2">
                  Choose a connection first.
                </p>
              )}
            </div>
            {AsyncResult.isFailure(connections) && <p role="alert">Couldn’t load connections.</p>}
            {AsyncResult.isSuccess(connections) && !choices.length && (
              <p className="text-xs text-fg-muted">Add a key in Providers to use a hosted model.</p>
            )}
            <form.Field name="model">
              {(field) => (
                <Field invalid={!!fieldError(field.state.meta)}>
                  {custom
                    ? (
                      <>
                        <FieldLabel>Model ID</FieldLabel>
                        <Input
                          value={model}
                          onBlur={field.handleBlur}
                          onChange={(event) => choose(event.currentTarget.value)}
                          placeholder="Enter your endpoint’s model ID"
                        />
                      </>
                    )
                    : (
                      <ModelPicker
                        loading={loadingModel}
                        value={chosen}
                        options={options}
                        change={choose}
                        placeholder={placeholder}
                      />
                    )}
                  {fieldError(field.state.meta) && <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>}
                </Field>
              )}
            </form.Field>
            {provider && !custom && sourceFailed && (
              <p role="alert" className="text-xs text-danger">
                Couldn’t load models. Check the connection and try again.
              </p>
            )}
            {custom && model && !rated && (
              <p className="text-xs text-fg-muted">Save this model as disabled until the provider recognizes it.</p>
            )}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {([["context", "Context"], ["maxTokens", "Max output"], ["concurrency", "Concurrency"]] as const).map((
                [name, label]
              ) => (
                <form.Field key={name} name={name}>
                  {(field) => (
                    <Field className="min-w-0" invalid={!!fieldError(field.state.meta)}>
                      <FieldLabel className="text-xs text-fg-muted">{label}</FieldLabel>
                      <Input
                        inputMode="numeric"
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
              ))}
            </div>
            <form.Field name="modes">
              {(field) => (
                <Field invalid={!!fieldError(field.state.meta)}>
                  <fieldset className="flex min-w-0 flex-wrap gap-1.5 [&>label]:grow [&>label]:basis-[45%] sm:[&>label]:basis-[30%]">
                    <legend className="mb-2">Capabilities</legend>
                    {mode.literals.filter((item) =>
                      provider === "openai" ||
                      (!(item === "image" || item === "transcription") &&
                        !(provider === "anthropic" && item === "embedding"))
                    ).map((item) => (
                      <label key={item} className={choiceClass}>
                        <Checkbox
                          checked={field.state.value.includes(item)}
                          onCheckedChange={(checked) =>
                            field.handleChange(
                              checked === true
                                ? [...field.state.value, item]
                                : field.state.value.filter((value) => value !== item)
                            )}
                        />
                        {item}
                      </label>
                    ))}
                    {(["streaming", "tools"] as const).map((name) => (
                      <form.Field key={name} name={name}>
                        {(toggle) => (
                          <label className={choiceClass}>
                            <Checkbox
                              checked={toggle.state.value}
                              onCheckedChange={(checked) => toggle.handleChange(checked === true)}
                            />
                            {name}
                          </label>
                        )}
                      </form.Field>
                    ))}
                  </fieldset>
                  {fieldError(field.state.meta) && <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>}
                </Field>
              )}
            </form.Field>
            {modes.includes("embedding") && (
              <form.Field name="dimension">
                {(field) => (
                  <Field invalid={!!fieldError(field.state.meta)}>
                    <FieldLabel>Vector size</FieldLabel>
                    <NativeSelect
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(event) => field.handleChange(event.currentTarget.value)}
                    >
                      <option value="" disabled>Choose a size</option>
                      {embeddingDimension.literals.map((size) => (
                        <option key={size} value={size}>{format.number(size)} dimensions</option>
                      ))}
                    </NativeSelect>
                    <span className="text-xs text-fg-muted">
                      Use the size the model returns. Search accepts 384, 768, 1,024 or 1,536.
                    </span>
                    {fieldError(field.state.meta) && (
                      <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>
                    )}
                  </Field>
                )}
              </form.Field>
            )}
            <form.Field name="privacy">
              {(field) => (
                <Field invalid={!!fieldError(field.state.meta)}>
                  <fieldset className="flex flex-wrap gap-1.5">
                    <legend className="mb-2">Allowed input classes</legend>
                    {privacy.literals.map((item) => (
                      <label key={item} className={choiceClass}>
                        <Checkbox
                          checked={field.state.value.includes(item)}
                          onCheckedChange={(checked) =>
                            field.handleChange(
                              checked === true
                                ? [...field.state.value, item]
                                : field.state.value.filter((value) => value !== item)
                            )}
                        />
                        {item}
                      </label>
                    ))}
                  </fieldset>
                  {fieldError(field.state.meta) && <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>}
                </Field>
              )}
            </form.Field>
            <form.Field name="enabled">
              {(field) => (
                <Field invalid={!!fieldError(field.state.meta)}>
                  <label className="flex items-center justify-between gap-3 border-t border-hairline pt-3">
                    <span>Enable profile</span>
                    <Switch
                      checked={field.state.value}
                      onCheckedChange={(checked) => {
                        field.handleChange(checked === true)
                        field.handleBlur()
                      }}
                    />
                  </label>
                  {fieldError(field.state.meta) && <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>}
                </Field>
              )}
            </form.Field>
            {save.failure && (
              <p role="alert">
                {failureMessage(save.result) ??
                  "Couldn’t save. Check for conflicting profile names, revisions or an expired owner session."}
              </p>
            )}
          </DialogBody>
          <DialogFooter className="flex-row justify-end border-t border-hairline pt-3 pb-4 max-sm:[&_button]:h-9">
            <DialogClose size="md">Cancel</DialogClose>
            <Button
              type="submit"
              loading={save.pending}
              disabled={save.pending || loadingModel}
            >
              Save profile
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
