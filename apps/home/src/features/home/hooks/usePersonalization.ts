/**
 * Desktop preferences for wallpapers, shortcuts and widgets. The desktop reads them at start, so this hook stays on
 * the landing path while the panel that edits them loads on first open.
 * @stability unstable
 * @since 0.0.1
 */
import { useHomeScope } from "@envoyos/react-host/Preferences"
import { usePreference } from "@envoyos/react/Access"
import { installation } from "@envoyos/react/Branding"
import { useTheme } from "@envoyos/ui/theme"
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"

import { useLibrary } from "../../wallpapers/hooks/useLibrary.ts"
import { usePacks } from "../../wallpapers/hooks/usePacks.ts"
import { useRotationSlot } from "../../wallpapers/hooks/useRotationSlot.ts"
import { decodeRotation, playlistEntry, scheduled, wallClock } from "../../wallpapers/model/rotation.ts"
import { useSound } from "../../wallpapers/sound/Playback.tsx"
import { picture } from "../model/artwork.ts"
import { defaultScene, gallery, lastPoster, rememberPoster, rememberScene, type Wallpaper } from "../model/gallery.ts"
import { useMotion } from "./useMotion.ts"

/** @internal */
export const wallpaperModes = ["Fixed", "Adaptive", "Daily"]

/** @internal */
export const iconSizes = ["Small", "Medium", "Large"]

const defaults = installation?.defaults

/** @internal */
export function usePersonalization(preview: boolean, scenario?: string | null) {
  const scope = useHomeScope()
  const initial = gallery.find((entry) => entry.id === defaults?.wallpaper) ?? defaultScene
  const [savedWall, choose] = usePreference("home.background", initial.name)
  const [photo, setPhoto] = useState(() => picture("background", preview, scope))
  const [savedMode, saveMode] = usePreference(
    "home.wallpaperMode",
    wallpaperModes.find((value) => value.toLowerCase() === defaults?.wallpaperMode) ?? "Fixed"
  )
  const previewId = scenario === "gargantua" ? "horizon" : scenario === "kamakura" ? "garden" : scenario
  const [sample, setSample] = useState(gallery.find((scene) => scene.id === previewId)?.name)
  const wall = sample ?? savedWall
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
  const library = useLibrary(scope)
  const packs = usePacks(preview, (id) => {
    const name = gallery.find((entry) => entry.id === id)?.name
    if (wall === name) {
      setSample(undefined)
      choose(defaultScene.name)
    }
  })
  const [rotationValue, saveRotation] = usePreference("home.rotation", "{}", "json")
  const saved = useMemo(() => {
    const decoded = decodeRotation(rotationValue)

    return decoded._tag === "Some"
      ? decoded.value
      : { playlist: [], schedule: [], dark: gallery[1].name, random: false, interval: 30, start: 0 }
  }, [rotationValue])
  const dark = resolved === "dark"
  const bundled: ReadonlyArray<Wallpaper> = useMemo(() => [
    ...photo ? [{ name: "Photo", thumbnail: photo, layers: [] }] : [],
    ...gallery.map((entry) => {
      const installed = packs.installed.get(entry.id)

      return { ...entry, files: installed?.files, version: installed?.version }
    })
  ], [photo, packs.installed])
  const available = [
    ...bundled.filter((item) => !item.layers.length || item.files).map((item) => item.name),
    ...library.items.filter((item) => item.manifest.type !== "web" || item.trusted).map((item) => item.id)
  ]
  const rotation = available.includes(saved.dark) ? saved : { ...saved, dark: defaultScene.name }

  // Rotation modes change the wallpaper at slot boundaries, so the desktop renders at those moments only.
  const now = useRotationSlot({
    interval: mode === "Playlist" ? rotation.interval : undefined,
    start: rotation.start,
    times: [
      ...mode === "Schedule" ? rotation.schedule.map((slot) => slot.at) : [],
      ...library.items.flatMap((item) => item.manifest.schedule?.map((frame) => frame.at) ?? [])
    ],
    daily: mode === "Daily",
    timeZone: installation?.timeZone
  })

  const playlist = rotation.playlist.filter((id) => available.includes(id))
  const step = Math.max(0, Math.floor((now.getTime() - rotation.start) / (rotation.interval * 60000)))
  const requested = mode === "Schedule" ?
    scheduled(rotation.schedule, now, installation?.timeZone) ?? wall
    : mode === "Playlist" && playlist.length ?
    playlistEntry(playlist, step, rotation.random, rotation.start) ?? wall
    : mode === "Daily" ?
    available[wallClock(now, installation?.timeZone).days % available.length]!
    : mode === "Adaptive" && dark
    ? rotation.dark
    : wall
  const active = available.includes(requested) ? requested : defaultScene.name
  const artwork = library.items.find((item) => item.id === active)
  const scenePending = packs.loading || library.loading &&
      (mode === "Daily" || mode === "Playlist" || (!artwork && requested.startsWith("wall-")))
  const artworkScene = useMemo(() => artwork && { name: artwork.id, thumbnail: "", layers: [] }, [artwork])
  const scene: Wallpaper = artworkScene ?? bundled.find((item) => item.name === active) ?? defaultScene
  const [power, setPower] = usePreference("home.wallpaperPower", "Normal")
  const [rate, setRate] = usePreference("home.wallpaperRate", "30")
  const fps = rate === "15" || rate === "60" ? Number(rate) : 30

  const [poster] = useState(() => lastPoster(preview))
  // A bundled scene without its pack on this device paints Dusk. Personalization says so.
  const missingPack = !scenePending && !artwork && scene.id !== undefined && scene.id !== defaultScene.id &&
      !scene.files
    ? scene.name
    : undefined
  // A scene scenario installs the pack it shows from the local fixtures once, into the preview's own store.
  const scenarioPack = preview && gallery.some((entry) => entry.id === previewId && entry.id !== defaultScene.id)
    ? previewId
    : undefined
  const registered = useRef(false)

  useEffect(() => {
    if (!scenarioPack || registered.current || packs.loading || packs.installed.has(scenarioPack)) return

    registered.current = true
    packs.download(scenarioPack, "standard")
  }, [scenarioPack, packs])

  useLayoutEffect(() => {
    if (scenePending) return

    rememberScene(active, preview)
    rememberPoster(active, fit, preview)
  }, [active, fit, preview, scenePending])

  const sound = useSound()
  const motion = useMotion(scene)
  const position: "left" | "right" | "bottom" = edge === "left" || edge === "right" ? edge : "bottom"
  return {
    scene,
    scenePending,
    missingPack,
    poster,
    packs,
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
