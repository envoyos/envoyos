/**
 * The smart and the fast model, each changed in place.
 * @stability unstable
 * @since 0.0.1
 */
import { type CatalogEntry, catalogModel } from "@envoyos/protocol/ai/Catalog"
import type { Connection } from "@envoyos/protocol/ai/Connections"
import type { Profile } from "@envoyos/protocol/ai/Profiles"
import { useAtomValue } from "@envoyos/react/Runtime"
import { buttonVariants } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { SparklesIcon, ZapIcon } from "@envoyos/ui/icons"
import { ProviderMark } from "@envoyos/ui/provider-mark"
import {
  Select,
  SelectContent,
  SelectEmpty,
  SelectGroup,
  SelectGroupLabel,
  SelectItem,
  SelectSearch,
  SelectTrigger
} from "@envoyos/ui/select"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { Exit, Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { Confirm } from "../../../components/Confirm.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { providerLabel } from "../../../lib/providers.ts"
import { catalogAtom } from "../atoms/catalog.ts"
import { saveProfile } from "../atoms/profiles.ts"
import { providersAtom } from "../atoms/providers.ts"
import { type DefaultModel, defaultModels } from "../model/defaultModels.ts"
import { profileValues } from "../model/modelDefaults.ts"
import { priceLabel, profilePrice } from "../model/modelPrice.ts"
import { modelProfileForm } from "../model/modelProfileForm.ts"
import { ModelDialog } from "./ModelDialog.tsx"

type Key = typeof Connection.Type
type Entry = typeof CatalogEntry.Type

const icons = { smart: SparklesIcon, fast: ZapIcon } satisfies Record<DefaultModel, unknown>

// The last option of the menu, which opens the dialog for a local model, an own endpoint or finer settings.
const other = "other"

/**
 * Two rows that choose the smart and the fast model. Picking a model saves it.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DefaultModels({ profiles }: { profiles: ReadonlyArray<typeof Profile.Type> }) {
  const connections = useAtomValue(providersAtom)
  const catalog = useAtomValue(catalogAtom)

  const loading = AsyncResult.isInitial(connections) || AsyncResult.isInitial(catalog)
  const keys = Option.getOrElse(AsyncResult.value(connections), () => []).filter((item) => item.enabled)
  const entries = Option.getOrElse(AsyncResult.value(catalog), () => [])

  return (
    <SettingsList aria-label="Your models">
      {defaultModels.map((item) => (
        <DefaultModelRow
          key={item.name}
          {...item}
          current={profiles.find((profile) => profile.name === item.name)}
          keys={keys}
          entries={entries}
          loading={loading}
        />
      ))}
    </SettingsList>
  )
}

function DefaultModelRow({ name, title, hint, current, keys, entries, loading }: {
  name: DefaultModel
  title: string
  hint: string
  current: typeof Profile.Type | undefined
  keys: ReadonlyArray<Key>
  entries: ReadonlyArray<Entry>
  loading: boolean
}) {
  const { href, notify } = useScreen()
  const format = useFormat()
  const save = useWrite(saveProfile(name))
  const [custom, openCustom] = useState(false)
  const [moving, move] = useState<{ key: Key; model: string }>()
  const [unfit, setUnfit] = useState(false)

  const Icon = icons[name]
  const groups = keys.map((key) => ({
    key,
    models: entries.filter((entry) => entry.provider === key.provider)
  })).filter(({ models }) => models.length)
  const price = current && priceLabel(current.provider, profilePrice(current, entries), format)

  function choose(key: Key, model: string) {
    const entry = catalogModel(entries, key.provider, model)
    const decoded = Schema.decodeUnknownOption(modelProfileForm({
      current,
      provider: key.provider,
      connection: key.id,
      integration: undefined,
      pricing: undefined,
      rated: !!entry
    }))({
      ...profileValues({ name, model, provider: key.provider, entry, current }),
      enabled: true
    })
    setUnfit(Option.isNone(decoded))
    if (Option.isNone(decoded)) return

    void save.submit({ profile: { ...decoded.value, default: name }, previous: current }).then((exit) => {
      if (Exit.isFailure(exit)) return

      move(undefined)
      notify(title + " model saved")
    })
  }

  function pick(value: string) {
    if (value === other) return openCustom(true)

    const { key, model } = options.get(value) ?? {}
    if (!key || !model) return
    if (current?.roles?.length && current.provider !== key.provider) return move({ key, model })

    choose(key, model)
  }

  const options = new Map(
    groups.flatMap(({ key, models }) => models.map(({ model }) => [key.id + "/" + model, { key, model }] as const))
  )
  const selected = current?.connection ? current.connection + "/" + current.model : ""
  const failure = unfit
    ? "This model can’t do everything your apps ask of it. Choose another."
    : save.message()

  return (
    <SettingsRow
      icon={<Icon />}
      title={title}
      hint={failure && !moving
        ? <span role="alert" className="text-danger-fg">{failure}</span>
        : price
        ? <span className="tabular-nums">{price === "Free" ? "Free, on your server" : price + " per 1M tokens"}</span>
        : hint}
    >
      {!loading && !groups.length && !current
        ? (
          <a className={buttonVariants({ size: "sm", variant: "secondary" })} href={href("providers")}>
            Add a provider
          </a>
        )
        : (
          <Select<string>
            value={options.has(selected) ? selected : null}
            disabled={loading || save.pending}
            onValueChange={(value) => {
              if (value) pick(value)
            }}
          >
            <SelectTrigger
              className="w-72 max-w-full min-w-0"
              aria-label={title + " model"}
              aria-busy={loading || save.pending}
            >
              {loading
                ? <SkeletonBox width="60%" height={12} />
                : current
                ? (
                  <span className="flex min-w-0 flex-1 items-center gap-2 text-left">
                    <span className="grid size-4 shrink-0 place-items-center [&>*]:size-4">
                      <ProviderMark provider={current.provider} />
                    </span>
                    <span className="truncate" title={current.model}>{current.model}</span>
                    {!current.enabled && <span className="text-xs text-fg-muted">Off</span>}
                  </span>
                )
                : <span className="text-fg-subtle">Choose a model</span>}
            </SelectTrigger>
            <SelectContent className="min-w-96 max-sm:min-w-72">
              <SelectSearch placeholder="Search models" />
              <SelectEmpty>No matching models</SelectEmpty>
              {groups.map(({ key, models }) => (
                <SelectGroup key={key.id}>
                  <SelectGroupLabel>{key.name}</SelectGroupLabel>
                  {models.map((entry) => (
                    <SelectItem
                      key={entry.model}
                      value={key.id + "/" + entry.model}
                      icon={<ProviderMark provider={key.provider} />}
                    >
                      <span className="flex min-w-0 items-center gap-4">
                        <span className="min-w-0 flex-1 truncate" title={entry.model}>{entry.model}</span>
                        <span className="shrink-0 text-xs text-fg-muted tabular-nums">
                          {priceLabel(key.provider, entry, format)}
                        </span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectGroup>
              ))}
              <SelectItem value={other}>Another model…</SelectItem>
            </SelectContent>
          </Select>
        )}
      {custom && <ModelDialog current={current} fixed={name} close={() => openCustom(false)} />}
      {moving && (
        <Confirm
          title={"Move " + title + " to " + providerLabel("model", moving.key.provider) + "?"}
          action={"Use " + moving.model}
          danger={false}
          pending={save.pending}
          failure={failure}
          onConfirm={() => choose(moving.key, moving.model)}
          onCancel={() => {
            save.reset()
            setUnfit(false)
            move(undefined)
          }}
        >
          <p>Apps that use this model will send their prompts there.</p>
        </Confirm>
      )}
    </SettingsRow>
  )
}
