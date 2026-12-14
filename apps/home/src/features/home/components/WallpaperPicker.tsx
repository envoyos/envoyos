import { usePreference } from "@envoyos/react/Access"
import { Slider } from "@envoyos/ui/slider"
import { Switch } from "@envoyos/ui/switch"
import { Schema } from "effect"
import { useState } from "react"
import type { Wallpaper } from "../model/gallery.ts"
import type { usePersonalization } from "./Personalization.tsx"

const settings = Schema.Struct({
  paused: Schema.Boolean,
  speed: Schema.Number,
  disabled: Schema.Array(Schema.String)
})
const decode = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Record(Schema.String, settings)))

/** @internal */
export function useMotion(scene: Wallpaper) {
  const [value, save] = usePreference("home.motion", "{}", "json")
  const saved = decode(value)
  const all = saved._tag === "Some" ? saved.value : {}
  const current = all[scene.name] ?? { paused: false, speed: 100, disabled: [] }
  const speed = Math.min(200, Math.max(25, current.speed))
  return {
    ...current,
    speed,
    layers: scene.layers.filter((layer) => !current.disabled.includes(layer)),
    change: (patch: Partial<typeof settings.Type>) =>
      save(JSON.stringify({ ...all, [scene.name]: { ...current, ...patch } }))
  }
}

/** @internal */
export function WallpaperPicker({ prefs: p }: { prefs: ReturnType<typeof usePersonalization> }) {
  const [filter, select] = useState("All")
  const { scene, motion } = p
  return (
    <>
      <div className="flex flex-wrap gap-1 mb-3">
        {["All", "Live", "Scenes", "Nature", "Prints", "Abstract", "Space"].map((group) => (
          <button
            key={group}
            aria-pressed={filter === group}
            className="rounded-full px-2.5 py-1 text-xs text-fg-muted hover:bg-hover aria-pressed:bg-selected aria-pressed:text-ink"
            onClick={() => select(group)}
          >
            {group}
          </button>
        ))}
      </div>
      <div
        key={filter}
        className="-mx-1 grid max-h-64 grid-cols-2 gap-3 overflow-y-auto p-1 sm:grid-cols-4"
      >
        {p.bundled.filter((item) =>
          filter === "All" || filter === item.group || (filter === "Live" && item.layers.length > 0)
        ).map((item) => (
          <button
            key={item.name}
            aria-label={item.name}
            aria-pressed={scene.name === item.name}
            className="relative grid gap-1 text-xs text-fg-muted hover:text-ink aria-pressed:text-ink aria-pressed:[&_img]:ring-2 aria-pressed:[&_img]:ring-accent-solid"
            onClick={() => {
              p.choose(item.name)
              p.setMode("Fixed")
            }}
          >
            <img
              loading="lazy"
              alt=""
              src={item.thumbnail}
              className="aspect-video w-full rounded-lg object-cover ring-offset-2 ring-offset-panel"
            />
            {item.layers.length > 0 && (
              <span
                aria-hidden="true"
                className="absolute top-1.5 left-1.5 rounded-full bg-black/60 px-1.5 py-px text-[10px] font-medium text-white"
              >
                Live
              </span>
            )}
            {item.name}
          </button>
        ))}
      </div>
      {scene.layers.length > 0 && (
        <div className="my-3 rounded-xl border border-hairline px-3 py-2.5">
          <label className="flex items-center justify-between font-medium">
            {scene.name}{" "}
            motion<Switch checked={!motion.paused} onCheckedChange={(on) => motion.change({ paused: !on })} />
          </label>
          {!motion.paused && (
            <>
              <p className="hidden motion-reduce:block text-xs text-fg-muted mt-2">
                Paused by your device’s reduced motion setting.
              </p>
              <div className="flex flex-wrap gap-1.5 my-3">
                {scene.layers.map((layer) => (
                  <button
                    key={layer}
                    aria-pressed={motion.layers.includes(layer)}
                    className="rounded-md border border-hairline px-2 py-1 text-xs text-fg-muted hover:bg-hover aria-pressed:border-accent-solid/20 aria-pressed:bg-accent-solid/10 aria-pressed:text-accent"
                    onClick={() =>
                      motion.change({
                        disabled: motion.layers.includes(layer)
                          ? [...motion.disabled, layer]
                          : motion.disabled.filter((v) => v !== layer)
                      })}
                  >
                    {layer}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-4 text-xs text-fg-muted">
                Speed<Slider
                  thumbLabels={["Animation speed"]}
                  min={25}
                  max={200}
                  step={25}
                  value={motion.speed}
                  onValueChange={(n) => motion.change({ speed: Number(n) })}
                />
                <span className="min-w-10 text-right tabular-nums">{motion.speed / 100}×</span>
              </div>
            </>
          )}
        </div>
      )}
    </>
  )
}
