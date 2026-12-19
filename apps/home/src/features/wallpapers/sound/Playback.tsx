/**
 * Only the desktop owns audio. Stream long music files and wake at cue boundaries.
 * @stability unstable
 * @since 0.0.1
 */
import type { Track } from "@envoyos/protocol/Wallpaper"
import { Effect, Fiber } from "effect"
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"

import { soundtrack } from "../../home/model/soundtrack.ts"
import { useSuspended } from "../hooks/useSuspended.ts"
import type { Preferences } from "../model/catalog.ts"

/** @internal */
export function useSound() {
  const [enabled, enable] = useState(false)
  const [volume, change] = useState(.5)
  const [levels, mix] = useState<Readonly<Record<string, number>>>({})
  const [error, report] = useState("")

  return { enabled, enable, volume, change, levels, mix, error, report }
}

/** @internal */
export function useTimeline(p: Preferences, covered: boolean) {
  const suspended = useSuspended()
  const paused = covered || suspended || p.power === "Low" || p.motion.paused ||
    (p.scene.layers.length > 0 && p.motion.layers.length === 0)
  const speed = p.motion.speed / 100
  const clock = useMemo(() => {
    let offset = 0
    let start = performance.now()
    let rate = 0

    const now = () => offset + (performance.now() - start) * rate / 1000

    return {
      id: p.active,
      now,
      update(seconds: number, next = rate) {
        offset = seconds
        start = performance.now()
        rate = next
      }
    }
  }, [p.active])
  const [revision, advance] = useState(0)
  const sync = useCallback((seconds: number) => {
    // The worker also reports its position on resize. Small frame offsets need no audible seek.
    const drift = Math.abs(clock.now() - seconds)
    clock.update(seconds)
    if (drift > .1) advance((n) => n + 1)
  }, [clock])

  useLayoutEffect(() => {
    clock.update(clock.now(), paused ? 0 : speed)
  }, [clock, speed, paused])

  return { clock, sync, revision, paused, speed }
}

type Timeline = ReturnType<typeof useTimeline>

function Channel({ timeline, track, file, volume, report }: {
  timeline: Timeline
  track: Track
  file: Blob | undefined
  volume: number
  report: (message: string) => void
}) {
  const ref = useRef<HTMLAudioElement | null>(null)
  const { clock, paused, revision, speed } = timeline
  const { entry, label, loop, repeat, at } = track

  useEffect(() => {
    const audio = new Audio()
    const url = file ? URL.createObjectURL(file) : entry
    ref.current = audio
    audio.preload = "metadata"
    audio.onerror = () => report("Couldn’t load " + label + ". Check the audio format.")
    audio.src = url

    return () => {
      audio.onerror = null
      audio.pause()
      audio.removeAttribute("src")
      audio.load()
      ref.current = null
      if (file) URL.revokeObjectURL(url)
    }
  }, [entry, file, label, report])

  useEffect(() => {
    if (ref.current) ref.current.volume = volume
  }, [entry, file, label, volume])

  const silent = volume === 0

  useEffect(() => {
    const audio = ref.current
    if (!audio || paused || silent) return

    let timer: number | undefined
    let task: Fiber.Fiber<void> | undefined
    audio.loop = loop
    audio.playbackRate = speed

    function play(player: HTMLAudioElement) {
      const elapsed = clock.now() - at
      const position = repeat && elapsed >= 0 ? elapsed % repeat : elapsed

      if (position < 0 || repeat) {
        const delay = position < 0 ? -position : (repeat ?? 0) - position
        timer = window.setTimeout(() => play(player), Math.ceil(delay * 1000 / speed))
      }
      if (position < 0 || !(player.duration > 0)) return

      if (!loop && position >= player.duration) {
        player.pause()
        return
      }

      player.currentTime = position % player.duration
      if (!player.paused) return

      task = Effect.runFork(
        Effect.tryPromise(() => player.play()).pipe(
          Effect.catch(() => Effect.sync(() => {
            window.clearTimeout(timer)
            report("Couldn’t play " + label + ". Turn sound off and on to retry.")
          }))
        )
      )
    }

    const ready = () => play(audio)
    if (audio.readyState >= 1) ready()
    else audio.addEventListener("loadedmetadata", ready, { once: true })

    return () => {
      audio.removeEventListener("loadedmetadata", ready)
      window.clearTimeout(timer)
      if (task) Effect.runFork(Fiber.interrupt(task))
      audio.pause()
    }
  }, [entry, file, label, clock, revision, paused, speed, silent, loop, repeat, at, report])

  return null
}

/** @internal */
export function Soundtrack({ prefs: p, timeline }: { prefs: Preferences; timeline: Timeline }) {
  const { artwork, scene, sound } = p
  const builtIn = "id" in scene ? scene.id : undefined

  useEffect(() => {
    sound.report("")
  }, [p.active, artwork, sound.enabled, sound.report])

  if (!sound.enabled || (artwork?.manifest.type === "web" && !artwork.trusted)) return null
  const tracks = artwork ? artwork.manifest.soundtrack ?? [] : soundtrack(builtIn)

  return tracks.map((track, index) => {
    const file = artwork?.files.get(track.entry)
    if (artwork && !file) return null

    const layer = track.label === "Crossing bell" ? "Train" : track.label
    if (builtIn === "garden" && p.motion.disabled.includes(layer)) return null

    const level = sound.levels[p.active + "/" + index] ?? track.volume

    return (
      <Channel
        key={timeline.clock.id + "/" + index}
        timeline={timeline}
        track={track}
        file={file}
        volume={sound.volume * level}
        report={sound.report}
      />
    )
  })
}
