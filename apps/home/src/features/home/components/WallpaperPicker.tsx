/**
 * Installed and downloadable wallpapers and motion settings for the selected scene.
 * @stability unstable
 * @since 0.0.1
 */
import { usePreference } from "@envoyos/react/Access"
import { installation } from "@envoyos/react/Branding"
import { Button } from "@envoyos/ui/button"
import { DownloadIcon } from "@envoyos/ui/icons"
import { Label } from "@envoyos/ui/label"
import { Slider } from "@envoyos/ui/slider"
import { Switch } from "@envoyos/ui/switch"
import { Toggle } from "@envoyos/ui/toggle"
import { Schema } from "effect"

import { needsDownload } from "../../wallpapers/model/catalog.ts"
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

/** @internal */
export function WallpaperPicker({ prefs: p, openLibrary }: {
  prefs: ReturnType<typeof usePersonalization>
  openLibrary: () => void
}) {
  const { scene, motion } = p

  return (
    <>
      <div className="grid grid-cols-2 gap-3 @min-[510px]:grid-cols-4">
        {p.bundled.map((item) => (
          <Button
            variant="unstyled"
            size="custom"
            key={item.name}
            aria-label={item.name}
            aria-pressed={scene.name === item.name}
            aria-description={needsDownload(item) ? "Open in the library to download" : undefined}
            className="group grid min-w-0 content-start gap-1.5 rounded-lg text-xs text-fg-muted transition-colors hover:text-ink aria-pressed:text-ink aria-pressed:[&_img]:ring-2 aria-pressed:[&_img]:ring-accent-solid"
            onClick={() => {
              if (needsDownload(item)) {
                p.library.select(item.name)
                openLibrary()
                return
              }

              p.choose(item.name)
              p.setMode("Fixed")
            }}
          >
            <span className="relative">
              <img
                loading="lazy"
                alt=""
                src={item.thumbnail}
                className="aspect-video w-full rounded-lg object-cover ring-offset-2 ring-offset-panel transition-[filter] group-hover:brightness-110 group-active:brightness-90"
              />
              {needsDownload(item) && (
                <span className="absolute bottom-1.5 right-1.5 grid size-6 place-items-center rounded-full bg-black/60 text-white backdrop-blur-md">
                  <DownloadIcon size={14} />
                </span>
              )}
            </span>
            <span className="truncate">{item.name}</span>
          </Button>
        ))}
      </div>
      {scene.layers.length > 0 && (
        <div className="my-3 rounded-xl border border-hairline px-3 py-2.5">
          <Label className="flex w-full items-center justify-between font-medium">
            {scene.name}{" "}
            motion<Switch checked={!motion.paused} onCheckedChange={(on) => motion.change({ paused: !on })} />
          </Label>
          {!motion.paused && (
            <>
              <p className="hidden motion-reduce:block text-xs text-fg-muted mt-2">
                Paused by your device’s reduced motion setting.
              </p>
              <div className="flex flex-wrap gap-1.5 my-3">
                {scene.layers.map((layer) => (
                  <Toggle
                    key={layer}
                    variant="outline"
                    size="sm"
                    pressed={motion.layers.includes(layer)}
                    onPressedChange={(enabled) =>
                      motion.change({
                        disabled: enabled
                          ? motion.disabled.filter((value) => value !== layer)
                          : [...motion.disabled, layer]
                      })}
                  >
                    {layer}
                  </Toggle>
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
