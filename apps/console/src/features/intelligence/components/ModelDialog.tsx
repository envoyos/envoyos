/**
 * The dialog that adds a model or changes one: a provider, a model, and the rest under "More options".
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { Disclosure } from "@envoyos/ui/collapsible"
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@envoyos/ui/dialog"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { useFormat } from "@envoyos/ui/format-provider"
import { Input } from "@envoyos/ui/input"
import { useStore } from "@tanstack/react-form"
import { useEffect, useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import { providerLabel } from "../../../lib/providers.ts"
import { type ModelSubject, useModelForm } from "../hooks/useModelForm.ts"
import { modelTitle } from "../model/defaultModels.ts"
import { priceLabel } from "../model/modelPrice.ts"
import { ModelOptions, VectorSize } from "./ModelOptions.tsx"
import { ModelPicker, ProviderPicker } from "./ModelPicker.tsx"

// The fields under "More options". An error in one of them opens the section, so it is never hidden.
const optional = ["name", "context", "maxTokens", "concurrency", "modes", "privacy", "enabled"] as const

/**
 * Add a model, change a saved one, or choose a default model.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ModelDialog({ current, fixed, close }: ModelSubject & { close: () => void }) {
  const { href } = useScreen()
  const format = useFormat()
  const setup = useModelForm({ current, fixed, done: close })
  const { form, save, provider, custom, entry, model, modelsFailed } = setup

  // The provider lives outside the form, so its error shows once the owner tries to save.
  const [attempted, attempt] = useState(false)
  const [expanded, expand] = useState(false)

  const vectors = useStore(form.store, (state) => state.values.modes.includes("embedding"))
  const hidden = useStore(
    form.store,
    (state) => optional.some((name) => !!state.fieldMeta[name] && !!fieldError(state.fieldMeta[name]))
  )

  useEffect(() => {
    if (hidden) expand(true)
  }, [hidden])

  const name = current?.name ?? fixed
  const title = name ? modelTitle(name) + " model" : "Add a model"
  const keyless = !setup.loadingProviders && !setup.providersFailed && setup.providers.length === 1

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next && !save.pending) close()
      }}
    >
      <DialogContent showClose={!save.pending} className="sm:w-[480px]">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <form
          noValidate
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            attempt(true)

            if (!setup.loadingModels && provider) void form.handleSubmit()
          }}
        >
          <DialogBody className="grid grid-cols-1 gap-4 text-[13px]">
            <Field invalid={attempted && !provider}>
              <ProviderPicker
                loading={setup.loadingProviders}
                value={setup.selected}
                change={setup.selectProvider}
                options={setup.providers}
              />
              {attempted && !provider && <FieldError role="alert">Choose a provider first.</FieldError>}
              {setup.providersFailed && <FieldError role="alert">Couldn’t load your providers.</FieldError>}
              {keyless && (
                <p className="text-xs text-fg-muted">
                  <a
                    className="focus-ring rounded-sm text-accent underline decoration-accent/40 underline-offset-2 hover:decoration-accent"
                    href={href("providers")}
                  >
                    Add a provider key
                  </a>{" "}
                  to use a hosted model.
                </p>
              )}
            </Field>
            <form.Field name="model">
              {(field) => (
                <Field invalid={!!fieldError(field.state.meta)}>
                  {custom
                    ? (
                      <>
                        <FieldLabel>Model</FieldLabel>
                        <Input
                          value={model}
                          onBlur={field.handleBlur}
                          onChange={(event) => setup.choose(event.currentTarget.value)}
                          placeholder="The model’s ID at your provider"
                        />
                      </>
                    )
                    : (
                      <ModelPicker
                        loading={setup.loadingModels}
                        value={model}
                        options={setup.options}
                        entries={setup.entries}
                        provider={provider}
                        change={setup.choose}
                        placeholder={!provider
                          ? "Choose a provider first"
                          : modelsFailed
                          ? "Models unavailable"
                          : "No models found"}
                      />
                    )}
                  {fieldError(field.state.meta) && <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>}
                  {modelsFailed && (
                    <FieldError role="alert">Couldn’t load models. Check the provider and try again.</FieldError>
                  )}
                  {model && provider && !modelsFailed && (
                    <p className="text-xs text-fg-muted">
                      {setup.rated
                        ? provider === "ollama"
                          ? "Runs on your own server, free of charge."
                          : priceLabel(provider, entry ?? current?.pricing, format) + " per million tokens."
                        : "This model has no known price, so save it turned off for now."}
                    </p>
                  )}
                </Field>
              )}
            </form.Field>
            {vectors && <VectorSize form={form} />}
            {setup.moving && (
              <p role="note" className="rounded-md bg-field px-3 py-2.5 text-xs text-fg-muted">
                Apps that use this model will send their prompts to {providerLabel("model", setup.moving)}.
              </p>
            )}
            <Disclosure label="More options" open={expanded} onOpenChange={expand}>
              <ModelOptions form={form} provider={provider} named={!!name} />
            </Disclosure>
            {save.message() && <p role="alert">{save.message()}</p>}
          </DialogBody>
          <DialogFooter>
            <DialogClose size="md">Cancel</DialogClose>
            <Button type="submit" loading={save.pending} disabled={save.pending || setup.loadingModels}>
              {name ? "Save" : "Add model"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
