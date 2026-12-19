/**
 * Release temporary URLs whenever the selected wallpaper or its active frame changes.
 * @stability unstable
 * @since 0.0.1
 */
import { ImageIcon } from "@envoyos/ui/icons"
import { lazy, useEffect, useRef, useState } from "react"

import type { Card, Preferences } from "../model/catalog.ts"
import { frame } from "../model/rotation.ts"
import type { Artwork } from "../model/storage.ts"
import { useControls } from "../web/Properties.tsx"
import { WebWallpaper } from "../web/WebWallpaper.tsx"

const ScenePlayer = lazy(() => import("../scenes/ScenePlayer.tsx").then((module) => ({ default: module.ScenePlayer })))

function useSource(file: Blob | undefined) {
  const [source, set] = useState("")

  useEffect(() => {
    const url = file ? URL.createObjectURL(file) : ""
    set(url)

    return () => {
      if (url) URL.revokeObjectURL(url)
    }
  }, [file])

  return source
}

function still(item: Artwork) {
  const { manifest, files } = item

  return files.get(manifest.poster ?? manifest.preview ?? manifest.entry)
}

/** @internal */
export function Thumbnail({ card }: { card: Card }) {
  const item = card.custom
  const file = item?.files.get(item.manifest.preview ?? "") ?? (item ? still(item) : undefined)
  const source = useSource(file?.type.startsWith("image/") ? file : undefined)
  const url = card.original?.thumbnail ?? source

  return url
    ? <img alt="" loading="lazy" className="size-full object-cover" src={url} />
    : <Placeholder name={card.type} />
}

function Placeholder({ name }: { name: string }) {
  return (
    <div className="grid size-full place-content-center justify-items-center gap-2 bg-[#1c2e45] text-xs capitalize text-white/80">
      <ImageIcon size={28} />
      {name} wallpaper
    </div>
  )
}

function Movie(
  { source, speed, fail, paused, fit }: {
    source: string
    speed: number
    fail: () => void
    paused: boolean
    fit: string
  }
) {
  const ref = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    const video = ref.current
    if (!video || !source) return

    video.playbackRate = speed / 100
    video.muted = true

    if (paused) {
      video.pause()
      return
    }

    let active = true
    void video.play().catch(() => {
      if (active) fail()
    })

    return () => {
      active = false
      video.pause()
    }
  }, [source, speed, paused, fail])

  return source
    ? (
      <video
        aria-hidden="true"
        muted
        playsInline
        loop
        preload="auto"
        ref={ref}
        src={source}
        onError={fail}
        className={fit}
      />
    )
    : null
}

/** @internal */
export function Player(
  { item, prefs, paused, speed }: { item: Artwork; prefs: Preferences; paused: boolean; speed: number }
) {
  const { manifest, files } = item
  const [failed, setFailed] = useState(false)
  const [fail] = useState(() => () => setFailed(true))
  const [hidden, setHidden] = useState(document.hidden)
  const [reduced, reduce] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches)
  const { values } = useControls(item)
  const path = frame(manifest, prefs.dark, prefs.now)
  const source = useSource(files.get(path))
  const fallback = still(item)
  const poster = useSource(fallback?.type.startsWith("image/") ? fallback : undefined)
  const fit = "size-full " +
    (prefs.fit === "Fit" ? "object-contain" : prefs.fit === "Center" ? "object-none" : "object-cover")
  const stopped = paused || reduced || hidden || prefs.power === "Low"

  useEffect(() => {
    const motion = matchMedia("(prefers-reduced-motion: reduce)")
    const update = () => {
      setHidden(document.hidden)
      reduce(motion.matches)
    }

    document.addEventListener("visibilitychange", update)
    motion.addEventListener("change", update)

    return () => {
      document.removeEventListener("visibilitychange", update)
      motion.removeEventListener("change", update)
    }
  }, [])

  if (!failed) {
    if (item.scene) {
      return (
        <ScenePlayer
          scene={item.scene}
          files={files}
          fit={prefs.fit}
          speed={speed / 100}
          dark={prefs.dark}
          paused={stopped}
          fps={prefs.fps}
          onError={fail}
        />
      )
    }

    if (manifest.type === "web" && item.trusted && !(prefs.power === "Low" && poster)) {
      return (
        <WebWallpaper
          files={files}
          entry={manifest.entry}
          settings={values}
          images={Object.keys(manifest.settings ?? {}).filter((key) => manifest.settings?.[key]?.type === "image")}
          paused={stopped}
          fps={prefs.fps}
          dark={prefs.dark}
          speed={speed}
          onError={fail}
        />
      )
    }

    if (manifest.type === "image" || manifest.type === "dynamic") {
      return source ? <img className={fit} alt="" src={source} onError={fail} /> : null
    }
    if (manifest.type === "video" && (!stopped || !poster)) {
      return <Movie source={source} speed={speed} fail={fail} paused={stopped} fit={fit} />
    }
  }

  return poster ? <img src={poster} alt="" className={fit} /> : <Placeholder name={manifest.type} />
}
