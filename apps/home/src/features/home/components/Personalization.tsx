import { useHomeScope } from "@envoyos/react-host/Preferences"
import { usePreference } from "@envoyos/react/Access"
import { installation } from "@envoyos/react/Branding"
import { useNow } from "@envoyos/react/Browser"
import { SegmentedControl, SegmentedControlItem } from "@envoyos/ui/segmented-control"
import { Slider } from "@envoyos/ui/slider"
import { Switch } from "@envoyos/ui/switch"
import { ThemeSwitch, useTheme } from "@envoyos/ui/theme"
import { useState } from "react"
import { picture } from "../model/artwork.ts"
import { gallery } from "../model/gallery.ts"
import type { Widget } from "../model/widgets.ts"
import { Picture } from "./Picture.tsx"
import { useMotion, WallpaperPicker } from "./WallpaperPicker.tsx"
import { WidgetSettings } from "./WidgetSettings.tsx"

const wallpaperModes = ["Fixed", "Adaptive", "Daily"]
const iconSizes = ["Small", "Medium", "Large"]
const defaults = installation?.defaults
const initialWallpaper = gallery.find((scene) => scene.id === defaults?.wallpaper)?.name ?? gallery[0].name

/** @internal */
export function usePersonalization(preview: boolean) {
  const scope = useHomeScope()
  const [wall, choose] = usePreference("home.background", initialWallpaper)
  const [photo, setPhoto] = useState(() => picture("background", preview, scope))
  const [mode, setMode] = usePreference(
    "home.wallpaperMode",
    wallpaperModes.find((value) => value.toLowerCase() === defaults?.wallpaperMode) ?? "Fixed"
  )
  const [fit, setFit] = usePreference("home.fit", "Fill")
  const [edge, setEdge] = usePreference("home.edge", defaults?.dockPosition ?? "bottom")
  const [size, setSize] = usePreference(
    "home.iconSize",
    iconSizes.find((value) => value.toLowerCase() === defaults?.iconSize) ?? "Medium"
  )
  const [auto, setAuto] = usePreference("home.autoHide", defaults?.dockAutoHide ? "on" : "off")
  const [icons, setIcons] = usePreference("home.shortcuts", defaults?.shortcuts === false ? "off" : "on")
  const [widgets, setWidgets] = usePreference("home.widgets", defaults?.widgets === false ? "off" : "on")
  const [dim, setDim] = usePreference("home.dim", "0")
  const [blur, setBlur] = usePreference("home.blur", "0")
  const [accent, setAccent] = usePreference("accent", "blue")
  const { resolved } = useTheme()
  const now = useNow(60000)
  const bundled = photo
    ? [{ name: "Photo", thumbnail: photo, layers: [] }, ...gallery]
    : gallery
  const scene = mode === "Daily"
    ? gallery[Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000) % gallery.length]
    : mode === "Adaptive" && resolved === "dark"
    ? gallery[2]
    : bundled.find((item) => item.name === wall) ?? gallery[0]
  const motion = useMotion(scene)
  const position: "left" | "right" | "bottom" = edge === "left" || edge === "right" ? edge : "bottom"
  return {
    scene,
    motion,
    bundled,
    photo,
    setPhoto,
    wall,
    choose,
    mode,
    setMode,
    fit,
    setFit,
    position,
    setEdge,
    size,
    setSize,
    auto,
    setAuto,
    icons: icons === "on",
    toggleIcons: () => setIcons(icons === "on" ? "off" : "on"),
    widgets: widgets === "on",
    toggleWidgets: () => setWidgets(widgets === "on" ? "off" : "on"),
    dim: Number(dim) || 0,
    blur: Number(blur) || 0,
    setDim,
    setBlur,
    accent,
    setAccent
  }
}
function Choices(
  { name, options, value, change }: {
    name: string
    options: Array<string>
    value: string
    change: (value: string) => void
  }
) {
  return (
    <SegmentedControl
      size="sm"
      aria-label={name}
      value={value}
      onValueChange={(next) => {
        if (typeof next === "string") change(next)
      }}
    >
      {options.map((option) => (
        <SegmentedControlItem className="capitalize px-2" key={option} value={option}>{option}</SegmentedControlItem>
      ))}
    </SegmentedControl>
  )
}
const row = "flex flex-wrap items-center justify-between gap-2 py-2"
/** @internal */
export function Personalization(
  { prefs: p, preview, items }: {
    prefs: ReturnType<typeof usePersonalization>
    preview: boolean
    items: ReadonlyArray<Widget>
  }
) {
  const [section, setSection] = useState("Wallpaper")
  return (
    <div className="p-5 text-[13px]">
      <div className="mb-4 flex justify-center">
        <Choices
          name="Personalization"
          value={section}
          change={setSection}
          options={["Wallpaper", "Desktop", "Widgets"]}
        />
      </div>
      {section === "Wallpaper" && (
        <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold">Background</span>
            <Picture
              id="background"
              preview={preview}
              change={(url) => {
                p.setPhoto(url)
                p.choose(url ? "Photo" : initialWallpaper)
                p.setMode("Fixed")
              }}
            />
          </div>
          <WallpaperPicker prefs={p} />
          <div className={row}>
            Change<Choices
              name="Change wallpaper"
              options={wallpaperModes}
              value={p.mode}
              change={p.setMode}
            />
          </div>
          {p.mode === "Adaptive" && <p className="text-xs text-fg-muted">Switches to Far orbit in dark mode.</p>}
          <div className={row}>
            Image fit<Choices name="Image fit" options={["Fill", "Fit", "Center"]} value={p.fit} change={p.setFit} />
          </div>
          <div className="grid grid-cols-[auto_1fr] items-center gap-4 pt-2">
            Dimming<Slider
              thumbLabels={["Dimming"]}
              value={p.dim}
              max={80}
              step={5}
              onValueChange={(n) => p.setDim(String(n))}
            />Blur<Slider thumbLabels={["Blur"]} value={p.blur} max={24} onValueChange={(n) => p.setBlur(String(n))} />
          </div>
          <p className="mt-4 text-xs text-fg-muted">Uploaded pictures stay in this browser.</p>
        </>
      )}
      {section === "Desktop" && (
        <div className="divide-y divide-hairline">
          <div className={row}>
            Theme<ThemeSwitch className="w-32" />
          </div>
          <div className={row}>
            Accent<div className="flex gap-2">
              {["blue", "purple", "pink", "orange", "yellow", "green"].map((tone) => (
                <button
                  key={tone}
                  aria-label={tone + " accent"}
                  aria-pressed={p.accent === tone}
                  data-swatch={tone}
                  onClick={() => p.setAccent(tone)}
                  className="size-5 rounded-full bg-[var(--swatch,#2081f9)] aria-pressed:outline-2 outline-offset-2 outline-icon-muted"
                />
              ))}
            </div>
          </div>
          <label className={row}>
            Show shortcuts<Switch checked={p.icons} onCheckedChange={p.toggleIcons} />
          </label>
          <div className={row}>
            Icon size<Choices
              name="Icon size"
              options={iconSizes}
              value={p.size}
              change={p.setSize}
            />
          </div>
          <div className={row + " max-sm:hidden"}>
            Dock position<Choices
              name="Dock position"
              options={["left", "bottom", "right"]}
              value={p.position}
              change={p.setEdge}
            />
          </div>
          <label className={row + " max-sm:hidden"}>
            Automatically hide dock<Switch
              checked={p.auto === "on"}
              onCheckedChange={(checked) => p.setAuto(checked ? "on" : "off")}
            />
          </label>
        </div>
      )}
      {section === "Widgets" && (
        <>
          <label className={row}>
            Show widgets<Switch checked={p.widgets} onCheckedChange={p.toggleWidgets} />
          </label>
          <WidgetSettings items={items} />
        </>
      )}
    </div>
  )
}
