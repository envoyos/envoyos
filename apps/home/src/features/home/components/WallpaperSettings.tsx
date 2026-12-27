/**
 * The Wallpaper section of Personalization: the picker, how the picture sits on the screen, and when it changes.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { Disclosure } from "@envoyos/ui/collapsible"
import { ImageIcon } from "@envoyos/ui/icons"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { Slider } from "@envoyos/ui/slider"

import { VolumeRows } from "../../wallpapers/sound/Volume.tsx"
import { type usePersonalization, wallpaperModes } from "../hooks/usePersonalization.ts"
import { defaultScene } from "../model/gallery.ts"
import { Choices } from "./Choices.tsx"
import { Picture } from "./Picture.tsx"
import { WallpaperPicker } from "./WallpaperPicker.tsx"

/** @internal */
export function WallpaperSettings({ prefs: p, preview, openLibrary }: {
  readonly prefs: ReturnType<typeof usePersonalization>
  readonly preview: boolean
  readonly openLibrary: () => void
}) {
  const dark = p.bundled.find((item) => item.id === p.rotation.dark)?.name ??
    p.library.items.find((item) => item.id === p.rotation.dark)?.manifest.name ?? p.rotation.dark

  return (
    <div className="grid gap-6">
      <section className="grid gap-3">
        <header className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="px-1 font-medium text-ink">Background</h3>
          <div className="flex flex-wrap items-center gap-2">
            {p.photo && (
              <Picture
                id="background"
                preview={preview}
                change={(url) => {
                  p.setPhoto(url)
                  p.choose(url ? "photo" : defaultScene.id)
                  p.setMode("Fixed")
                }}
              />
            )}
            <Button variant="secondary" onClick={openLibrary}>
              <ImageIcon />Wallpaper library
            </Button>
          </div>
        </header>
        {p.missingPack && (
          <p role="status" className="px-1 text-xs text-fg-muted">
            {p.missingPack} isn’t on this device yet, so Home shows {defaultScene.name}.
          </p>
        )}
        <WallpaperPicker prefs={p} openLibrary={openLibrary} />
      </section>
      <SettingsList>
        <SettingsRow title="Change it" hint={p.mode === "Adaptive" ? "Dark mode shows " + dark + "." : undefined}>
          <Choices
            name="Change wallpaper"
            options={wallpaperModes}
            value={p.mode}
            change={p.setMode}
          />
        </SettingsRow>
        <SettingsRow title="Image fit">
          <Choices
            name="Image fit"
            options={["Fill", "Fit", "Center"].map((value) => ({ value, label: value }))}
            value={p.fit}
            change={p.setFit}
          />
        </SettingsRow>
        <VolumeRows prefs={p} />
      </SettingsList>
      <Disclosure label="More options">
        <SettingsList>
          <SettingsRow title="Dimming">
            <Slider
              className="w-52"
              thumbLabels={["Dimming"]}
              value={p.dim}
              max={80}
              step={5}
              onValueChange={(next) => p.setDim(String(next))}
            />
            <span className="w-9 text-right text-xs text-fg-muted tabular-nums">{p.dim}%</span>
          </SettingsRow>
          <SettingsRow title="Blur">
            <Slider
              className="w-52"
              thumbLabels={["Blur"]}
              value={p.blur}
              max={24}
              onValueChange={(next) => p.setBlur(String(next))}
            />
            <span className="w-9 text-right text-xs text-fg-muted tabular-nums">{p.blur}px</span>
          </SettingsRow>
        </SettingsList>
      </Disclosure>
    </div>
  )
}
