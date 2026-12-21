/**
 * Saved motion settings for each wallpaper scene.
 * @stability unstable
 * @since 0.0.1
 */
import { usePreference } from "@envoyos/react/Access"
import { installation } from "@envoyos/react/Branding"
import { Schema } from "effect"
import { useMemo } from "react"

import type { Wallpaper } from "../model/gallery.ts"

const settings = Schema.Struct({
  paused: Schema.Boolean,
  speed: Schema.Number,
  disabled: Schema.Array(Schema.String)
})
const decode = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Record(Schema.String, settings)))

/** @internal */
export function useMotion(scene: Wallpaper) {
  const [value, save] = usePreference("home.motion", "{}", "json")
  const all = useMemo(() => {
    const saved = decode(value)

    return saved._tag === "Some" ? saved.value : {}
  }, [value])
  const previous = scene.id === "horizon" ? all["Event horizon"] : scene.id === "orbit" ? all["Far orbit"] : undefined
  const current = all[scene.name] ?? previous ??
    { paused: installation?.defaults?.wallpaperMotion === false, speed: 100, disabled: [] }
  const speed = Math.min(200, Math.max(25, current.speed))

  return {
    ...current,
    speed,
    layers: scene.layers.filter((layer) => !current.disabled.includes(layer)),
    change: (patch: Partial<typeof settings.Type>) =>
      save(JSON.stringify({ ...all, [scene.name]: { ...current, ...patch } }))
  }
}
