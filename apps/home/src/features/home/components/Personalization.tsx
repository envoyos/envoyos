/**
 * Desktop preferences for wallpapers, shortcuts and widgets.
 * @stability unstable
 * @since 0.0.1
 */
import { useHomeScope } from "@envoyos/react-host/Preferences"
import { usePreference } from "@envoyos/react/Access"
import { installation } from "@envoyos/react/Branding"
import { useNow } from "@envoyos/react/Browser"
import { Button } from "@envoyos/ui/button"
import { Label } from "@envoyos/ui/label"
import { SegmentedControl, SegmentedControlItem } from "@envoyos/ui/segmented-control"
import { Slider } from "@envoyos/ui/slider"
import { Switch } from "@envoyos/ui/switch"
import { ThemeSwitch, useTheme } from "@envoyos/ui/theme"
import { useState } from "react"

import { useLibrary } from "../../wallpapers/hooks/useLibrary.ts"
import { decodeRotation, playlistEntry, scheduled } from "../../wallpapers/model/rotation.ts"
import { useSound } from "../../wallpapers/sound/Playback.tsx"
import { Volume } from "../../wallpapers/sound/Volume.tsx"
import { picture } from "../model/artwork.ts"
import { gallery } from "../model/gallery.ts"
import type { Widget } from "../model/widgets.ts"
import { Picture } from "./Picture.tsx"
import { useMotion, WallpaperPicker } from "./WallpaperPicker.tsx"
import { WidgetSettings } from "./WidgetSettings.tsx"

const wallpaperModes = ["Fixed", "Adaptive", "Daily"]

const iconSizes = ["Small", "Medium", "Large"]

const defaults = installation?.defaults

function migrateScene(name: string) {
  return name === "Moss garden" || name === "Kyoto crossing" ? gallery[1].name : name
}

const initialWallpaper = gallery.find((scene) => scene.id === defaults?.wallpaper)?.name ?? gallery[0].name

/** @internal */
export function usePersonalization(preview: boolean, scenario?: string | null) {
  const scope = useHomeScope()
  const [savedWall, choose] = usePreference("home.background", initialWallpaper)
  const [photo, setPhoto] = useState(() => picture("background", preview, scope))
  const [savedMode, saveMode] = usePreference(
    "home.wallpaperMode",
    wallpaperModes.find((value) => value.toLowerCase() === defaults?.wallpaperMode) ?? "Fixed"
  )
  const [sample, setSample] = useState(
    scenario === "horizon" ? gallery[3].name : scenario === "kamakura" ? gallery[1].name : undefined
  )
  const wall = sample ?? migrateScene(savedWall)
  const mode = sample ? "Fixed" : savedMode

  function setMode(next: string) {
    setSample(undefined)
    saveMode(next)
  }

  const [fit, setFit] = usePreference("home.fit", "Fill")
  const [edge, setEdge] = usePreference("home.edge", defaults?.dockPosition ?? "bottom")
  const [size, setSize] = usePreference(
    "home.iconSize",
    iconSizes.find((value) => value.toLowerCase() === defaults?.iconSize) ?? "Medium"
  )
  const [auto, setAuto] = usePreference("home.autoHide", defaults?.dockAutoHide ? "on" : "off")
  const [icons, setIcons] = usePreference("home.shortcuts", defaults?.shortcuts === false ? "off" : "on")
  const [showSampleWidgets, toggleSampleWidgets] = useState(false)
  const [widgets, setWidgets] = usePreference("home.widgets", defaults?.widgets === false ? "off" : "on")
  const [dim, setDim] = usePreference("home.dim", "0")
  const [blur, setBlur] = usePreference("home.blur", "0")
  const [accent, setAccent] = usePreference("accent", "blue")
  const { resolved } = useTheme()
  const now = useNow(mode === "Schedule" || mode === "Playlist" ? 1000 : 15000)
  const library = useLibrary(scope)
  const [rotationValue, saveRotation] = usePreference("home.rotation", "{}", "json")
  const decoded = decodeRotation(rotationValue)
  const rotation = decoded._tag === "Some"
    ? {
      ...decoded.value,
      dark: migrateScene(decoded.value.dark),
      playlist: decoded.value.playlist.map(migrateScene),
      schedule: decoded.value.schedule.map((slot) => ({ ...slot, entry: migrateScene(slot.entry) }))
    }
    : { playlist: [], schedule: [], dark: gallery[2].name, random: false, interval: 30, start: 0 }
  const dark = resolved === "dark"
  const bundled = photo
    ? [{ name: "Photo", thumbnail: photo, layers: [] }, ...gallery]
    : gallery
  const available = [
    ...bundled.map((item) => item.name),
    ...library.items.filter((item) => item.manifest.type !== "web" || item.trusted).map((item) => item.id)
  ]
  const playlist = rotation.playlist.filter((id) => available.includes(id))
  const step = Math.max(0, Math.floor((now.getTime() - rotation.start) / (rotation.interval * 60000)))
  const active = mode === "Schedule" ?
    scheduled(rotation.schedule, now) ?? wall
    : mode === "Playlist" && playlist.length ?
    playlistEntry(playlist, step, rotation.random, rotation.start) ?? wall
    : mode === "Daily" ?
    available[Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000) % available.length]!
    : mode === "Adaptive" && dark
    ? rotation.dark
    : wall
  const artwork = library.items.find((item) => item.id === active)
  const scene = artwork
    ? { name: artwork.id, thumbnail: "", layers: [] }
    : bundled.find((item) => item.name === active) ?? gallery[0]
  const [power, setPower] = usePreference("home.wallpaperPower", "Normal")
  const [rate, setRate] = usePreference("home.wallpaperRate", "30")
  const fps = rate === "15" || rate === "60" ? Number(rate) : 30

  const sound = useSound()
  const motion = useMotion(scene)
  const position: "left" | "right" | "bottom" = edge === "left" || edge === "right" ? edge : "bottom"
  return {
    scene,
    sound,
    library,
    artwork,
    active,
    dark,
    now,
    rotation,
    changeRotation: (patch: Partial<typeof rotation>) => saveRotation(JSON.stringify({ ...rotation, ...patch })),
    power,
    setPower,
    fps,
    setRate,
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
    widgets: sample ? showSampleWidgets : widgets === "on",
    toggleWidgets: () => sample ? toggleSampleWidgets(!showSampleWidgets) : setWidgets(widgets === "on" ? "off" : "on"),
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
const row = "flex w-full flex-wrap items-center justify-between gap-2 py-2"
/** @internal */
export function Personalization(
  { prefs: p, preview, items, openLibrary }: {
    prefs: ReturnType<typeof usePersonalization>
    preview: boolean
    items: ReadonlyArray<Widget>
    openLibrary: () => void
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
            <Button variant="secondary" onClick={openLibrary}>
              Open wallpaper library
            </Button>
            {p.photo && (
              <Picture
                id="background"
                preview={preview}
                change={(url) => {
                  p.setPhoto(url)
                  p.choose(url ? "Photo" : initialWallpaper)
                  p.setMode("Fixed")
                }}
              />
            )}
          </div>
          <WallpaperPicker prefs={p} />
          <div className="my-4 border-y border-hairline py-4">
            <Volume prefs={p} />
          </div>
          <div className={row}>
            Change<Choices
              name="Change wallpaper"
              options={wallpaperModes}
              value={p.mode}
              change={p.setMode}
            />
          </div>
          {p.mode === "Adaptive" && (
            <p className="text-xs text-fg-muted">
              Dark wallpaper:{" "}
              {p.library.items.find((item) => item.id === p.rotation.dark)?.manifest.name ?? p.rotation.dark}
            </p>
          )}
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
          <p className="mt-4 text-xs text-fg-muted">Import pictures, videos and packages in the wallpaper library.</p>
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
                <Button
                  variant="unstyled"
                  size="custom"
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
          <Label className={row}>
            Show shortcuts<Switch checked={p.icons} onCheckedChange={p.toggleIcons} />
          </Label>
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
          <Label className={row + " max-sm:hidden"}>
            Automatically hide dock<Switch
              checked={p.auto === "on"}
              onCheckedChange={(checked) => p.setAuto(checked ? "on" : "off")}
            />
          </Label>
        </div>
      )}
      {section === "Widgets" && (
        <>
          <Label className={row}>
            Show widgets<Switch checked={p.widgets} onCheckedChange={p.toggleWidgets} />
          </Label>
          <WidgetSettings items={items} />
        </>
      )}
    </div>
  )
}
