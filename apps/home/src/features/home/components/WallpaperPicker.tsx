/**
 * Installed and downloadable wallpapers and motion settings for the selected scene.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { DownloadIcon } from "@envoyos/ui/icons"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { Slider } from "@envoyos/ui/slider"
import { Switch } from "@envoyos/ui/switch"
import { Toggle } from "@envoyos/ui/toggle"

import { needsDownload } from "../../wallpapers/model/catalog.ts"
import type { usePersonalization } from "../hooks/usePersonalization.ts"

/** @internal */
export function WallpaperPicker({ prefs: p, openLibrary }: {
  prefs: ReturnType<typeof usePersonalization>
  openLibrary: () => void
}) {
  const { scene, motion } = p

  return (
    <>
      <div className="grid grid-cols-2 gap-3 @min-[510px]:grid-cols-5">
        {p.bundled.map((item) => (
          <Button
            variant="unstyled"
            size="custom"
            key={item.id}
            aria-label={item.name}
            aria-pressed={scene.id === item.id}
            aria-description={needsDownload(item) ? "Open in the library to download" : undefined}
            className="group grid min-w-0 content-start gap-1.5 rounded-lg text-xs text-fg-muted transition-colors hover:text-ink aria-pressed:text-ink aria-pressed:[&_img]:ring-2 aria-pressed:[&_img]:ring-accent-solid"
            onClick={() => {
              if (needsDownload(item)) {
                p.library.select(item.id)
                openLibrary()
                return
              }

              p.choose(item.id)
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
        <SettingsList className="mt-3">
          <SettingsRow title={scene.name + " motion"}>
            <Switch
              aria-label={scene.name + " motion"}
              checked={!motion.paused}
              onCheckedChange={(on) => motion.change({ paused: !on })}
            />
          </SettingsRow>
          {!motion.paused && (
            <>
              <SettingsRow stacked title="Moving parts">
                <p className="hidden text-xs text-fg-muted motion-reduce:block">
                  Paused by your device’s reduced motion setting.
                </p>
                <div className="flex flex-wrap gap-1.5">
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
              </SettingsRow>
              <SettingsRow title="Speed">
                <Slider
                  className="w-52"
                  thumbLabels={["Animation speed"]}
                  min={25}
                  max={200}
                  step={25}
                  value={motion.speed}
                  onValueChange={(next) => motion.change({ speed: Number(next) })}
                />
                <span className="w-9 text-right text-xs text-fg-muted tabular-nums">{motion.speed / 100}×</span>
              </SettingsRow>
            </>
          )}
        </SettingsList>
      )}
    </>
  )
}
