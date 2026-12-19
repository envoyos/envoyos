/**
 * Generate only the controls declared by the installed package.
 * @stability unstable
 * @since 0.0.1
 */
import type { Values } from "@envoyos/protocol/Wallpaper"
import { usePreference } from "@envoyos/react/Access"
import { Button } from "@envoyos/ui/button"
import { Slider } from "@envoyos/ui/slider"
import { Switch } from "@envoyos/ui/switch"
import { Effect, Schema } from "effect"
import { useMemo } from "react"

import type { Preferences } from "../model/catalog.ts"
import { archive, imagePreview } from "../model/packages.ts"
import type { Artwork } from "../model/storage.ts"

const decode = Schema.decodeUnknownOption(
  Schema.fromJsonString(Schema.Record(Schema.String, Schema.Union([Schema.String, Schema.Boolean, Schema.Finite])))
)

/** @internal */
export function useControls(item: Artwork | undefined) {
  const [saved, save] = usePreference("home.controls." + (item?.id ?? "builtin"), "{}", "json")
  const settings = item?.manifest.settings
  const values = useMemo(() => {
    const parsed = decode(saved)
    const stored: Values = parsed._tag === "Some" ? parsed.value : {}

    return Object.fromEntries(
      Object.entries(settings ?? {}).map(([key, field]) => {
        const value = stored[key]

        return [key, field.type === "image" || typeof value !== typeof field.default ? field.default : value]
      })
    ) as Values
  }, [saved, settings])

  return { values, save }
}

/** @internal */
export function Properties({ item, library }: { item: Artwork; library: Preferences["library"] }) {
  const { values, save } = useControls(item)
  const fields = item.manifest.settings

  if (!fields || !Object.keys(fields).length) return null

  return (
    <div className="space-y-3 border-t border-hairline pt-3 text-xs">
      <div className="flex items-center justify-between">
        <span className="font-medium">Customize</span>
        <Button size="sm" variant="ghost" onClick={() => save("{}")}>Reset values</Button>
      </div>
      {Object.entries(fields).map(([key, field]) => {
        const value = values[key]!
        const change = (next: number | boolean | string) => save(JSON.stringify({ ...values, [key]: next }))
        const input = "h-7 min-w-0 max-w-36 rounded-md bg-field px-2"

        if (field.type === "slider") {
          return (
            <div key={key} className="space-y-2">
              <div className="flex justify-between gap-3">
                {field.label}
                <span className="text-fg-muted">{value}</span>
              </div>
              <Slider
                thumbLabels={[field.label]}
                min={field.min}
                max={field.max}
                step={field.step ?? 1}
                value={Number(value)}
                onValueChange={(n) => change(Number(n))}
              />
            </div>
          )
        }

        return (
          <label key={key} className="flex flex-wrap items-center justify-between gap-2 wrap-anywhere">
            {field.label}
            {field.type === "toggle" && <Switch checked={value === true} onCheckedChange={change} />}
            {field.type === "select" && (
              <select className={input} value={String(value)} onChange={(event) => change(event.target.value)}>
                {field.options.map((option) => <option key={option}>{option}</option>)}
              </select>
            )}
            {(field.type === "text" || field.type === "color") && (
              <input
                type={field.type}
                className={input}
                value={String(value)}
                maxLength={512}
                onChange={(event) => change(event.target.value)}
              />
            )}
            {field.type === "image" && (item.remote ?
              <span>Duplicate to change artwork</span> :
              (
                <input
                  className="max-w-full"
                  type="file"
                  disabled={library.busy}
                  accept="image/png,image/jpeg,image/avif,image/webp"
                  onChange={(event) => {
                    const file = event.target.files?.[0]
                    event.target.value = ""
                    if (!file) return

                    library.run(Effect.gen(function*() {
                      const bitmap = yield* imagePreview(file)
                      const path = "overrides/" + key + "-" + crypto.randomUUID() +
                        (bitmap.type === "image/png" ? ".png" : ".webp")
                      const files = new Map(item.files)
                      const replacements = { ...item.replacements }
                      const old = replacements[key]

                      if (old) files.delete(old)
                      files.set(path, bitmap)
                      replacements[key] = path

                      const settings = { ...fields, [key]: { ...field, default: path } }
                      const next = { ...item, files, replacements, manifest: { ...item.manifest, settings } }

                      yield* archive(next)
                      yield* library.store(next)
                    }))
                  }}
                />
              ))}
          </label>
        )
      })}
    </div>
  )
}
