/**
 * The state behind the model dialog: the provider and model on offer, and the form that saves the choice.
 * @stability unstable
 * @since 0.0.1
 */
import { catalogModel } from "@envoyos/protocol/ai/Catalog"
import type { Profile, Provider } from "@envoyos/protocol/ai/Profiles"
import { useAtomValue } from "@envoyos/react/Runtime"
import { useForm } from "@tanstack/react-form"
import { Exit, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useEffect, useMemo, useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { catalogAtom, localModelsAtom } from "../atoms/catalog.ts"
import { profilesAtom, saveProfile } from "../atoms/profiles.ts"
import { providersAtom } from "../atoms/providers.ts"
import { type DefaultModel, modelTitle, suggestedName } from "../model/defaultModels.ts"
import { modelDefaults, profileValues } from "../model/modelDefaults.ts"
import { modelProfileForm } from "../model/modelProfileForm.ts"

/**
 * What the model dialog edits: a saved profile, one of the default models, or a new profile when both are missing.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ModelSubject {
  readonly current?: typeof Profile.Type | undefined
  readonly fixed?: DefaultModel | undefined
}

/**
 * Load the choices for a model and hold the form that saves it. `done` runs after a save.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useModelForm({ current, fixed, done }: ModelSubject & { readonly done: () => void }) {
  const { notify } = useScreen()
  const connections = useAtomValue(providersAtom)
  const catalog = useAtomValue(catalogAtom)
  const saved = useAtomValue(profilesAtom)

  const keys = AsyncResult.isSuccess(connections) ? connections.value : []
  const loadingProviders = AsyncResult.isInitial(connections)
  const [picked, pick] = useState(
    current?.connection ?? current?.integration ?? (current?.provider === "ollama" ? "ollama" : "")
  )
  // Until the owner picks one, a new model starts at the first provider that is on.
  const selected = picked || (keys.find((item) => item.enabled)?.id ?? "")
  const provider: typeof Provider.Type | undefined = selected === "ollama"
    ? "ollama"
    : selected && selected === current?.integration
    ? "anthropic"
    : loadingProviders && current?.connection === selected
    ? current.provider
    : keys.find((item) => item.id === selected)?.provider
  const local = provider === "ollama"
  const custom = provider === "compatible"
  const installed = useAtomValue(localModelsAtom(local))

  const entries = AsyncResult.isSuccess(catalog) ? catalog.value : []
  const options = local
    ? (AsyncResult.isSuccess(installed) ? installed.value : [])
    : entries.filter((item) => item.provider === provider).map((item) => item.model)
  const source: AsyncResult.AsyncResult<ReadonlyArray<unknown>, unknown> = local ? installed : catalog
  const loadingModels = loadingProviders || !!provider && !custom && AsyncResult.isInitial(source)

  const entryFor = (id: string) => provider ? catalogModel(entries, provider, id.trim()) : undefined
  const [model, setModel] = useState(current?.model ?? "")
  const chosen = model || (custom ? "" : options[0] ?? "")
  const entry = entryFor(chosen)
  const same = (id: string) => current?.provider === provider && current?.model === id ? current : undefined
  const rated = local || !!entry || !!same(chosen)?.pricing
  const integration = selected && selected === current?.integration ? selected : undefined

  const schema = useMemo(
    () =>
      modelProfileForm({
        current,
        provider: provider ?? "ollama",
        connection: !local && !integration ? selected : undefined,
        integration,
        pricing: entry ? undefined : same(chosen)?.pricing,
        rated
      }),
    [current, provider, local, selected, integration, chosen, entry, rated]
  )

  const profiles = AsyncResult.isSuccess(saved) ? saved.value : []
  const name = current?.name ?? fixed
  const save = useWrite(saveProfile(name ?? ""))
  const form = useForm({
    defaultValues: profileValues({
      name: name ?? suggestedName(chosen, profiles),
      model: chosen,
      provider,
      entry,
      current
    }),
    validators: { onChange: Schema.toStandardSchemaV1(schema) },
    onSubmit: ({ value }) => {
      const profile = Schema.decodeSync(schema)(value)

      return save.submit({
        // The name alone doesn't make a profile the default that apps get.
        profile: fixed ? { ...profile, default: fixed } : profile,
        previous: current
      }).then((exit) => {
        if (Exit.isFailure(exit)) return

        notify(modelTitle(value.name) + " model saved")
        done()
      })
    }
  })

  function choose(next: string) {
    setModel(next)
    form.setFieldValue("model", next)

    // The name follows the model until the owner types one.
    if (!name && !form.getFieldMeta("name")?.isTouched) {
      form.setFieldValue("name", suggestedName(next, profiles), { dontUpdateMeta: true })
    }

    const defaults = modelDefaults(next, entryFor(next), same(next))
    form.setFieldValue("context", defaults.context)
    form.setFieldValue("maxTokens", defaults.maxTokens)
    form.setFieldValue("modes", defaults.modes)
    form.setFieldValue("streaming", defaults.streaming)
    form.setFieldValue("tools", defaults.tools)
  }

  // Until the owner picks one, the first model of the provider stands selected, so the form holds it too.
  useEffect(() => {
    if (!model && chosen) choose(chosen)
  }, [model, chosen])

  return {
    form,
    save,
    choose,
    model: custom ? model : chosen,
    options,
    entries,
    entry,
    provider,
    custom,
    rated,
    loadingModels,
    loadingProviders,
    modelsFailed: !custom && !!provider && AsyncResult.isFailure(source),
    providersFailed: AsyncResult.isFailure(connections),
    /** Every provider the owner can pick, with the local one last. */
    providers: [
      ...keys,
      ...(current?.integration
        ? [{ id: current.integration, name: "Anthropic integration", provider: "anthropic", enabled: true }]
        : []),
      { id: "ollama", provider: "ollama", name: "Ollama", enabled: true }
    ],
    selected,
    selectProvider: (id: string) => {
      if (id === selected) return

      pick(id)
      choose("")
    },
    /** The provider the roles of a saved profile would move to, which then receives their prompts. */
    moving: current?.roles?.length && provider && provider !== current.provider ? provider : undefined
  }
}

/**
 * The model form, for the parts of the dialog that draw its fields.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type ModelForm = ReturnType<typeof useModelForm>
