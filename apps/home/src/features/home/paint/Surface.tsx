/**
 * Transfer a fresh canvas to each built-in and tear down its worker when the scene changes.
 * @stability unstable
 * @since 0.0.1
 */
import { useEffect, useEffectEvent, useRef } from "react"

import { illustration } from "./illustration.ts"
import type { PlaybackOptions } from "./player.ts"

interface Props extends PlaybackOptions {
  id: string
  files: ReadonlyMap<string, Blob>
  fallback: () => void
  onTimeline?: ((seconds: number) => void) | undefined
}

/** @internal */
export function Surface({ id, files, fallback, paused, fps, speed, muted, onTimeline }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const update = useRef<(() => void) | undefined>(undefined)
  const timeline = useEffectEvent((elapsed: number) => onTimeline?.(elapsed))
  const fail = useEffectEvent(fallback)
  const preferences = useEffectEvent(() => ({ paused, fps, speed, muted }))

  useEffect(() => {
    const container = host.current
    if (!container) return

    const images = illustration(id, files)?.images.map((name) => files.get(name))

    if (!images || images.some((file) => !file)) {
      fail()
      return
    }

    const canvas = document.createElement("canvas")
    let worker: Worker
    let surface: OffscreenCanvas | undefined

    try {
      surface = canvas.transferControlToOffscreen()
      worker = new Worker(new URL("./player.ts", import.meta.url), { type: "module" })
    } catch {
      fail()
      return
    }

    canvas.className = "block size-full opacity-0"
    container.append(canvas)

    function send() {
      const width = canvas.clientWidth
      const height = canvas.clientHeight
      if (!width || !height) return

      const maxWidth = id === "orbit" || id === "horizon" ? 15360 : 1920
      const scale = Math.min(devicePixelRatio, maxWidth / width)
      worker.postMessage({
        canvas: surface,
        images: surface ? images : undefined,
        width: Math.max(1, Math.round(width * scale)),
        height: Math.max(1, Math.round(height * scale)),
        id,
        options: preferences()
      }, surface ? [surface] : [])
      surface = undefined
    }

    worker.onerror = () => fail()
    worker.onmessage = ({ data }) => {
      if (typeof data === "number") {
        timeline(data)
        return
      }

      if (data === "ready") {
        canvas.classList.remove("opacity-0")
        canvas.dataset.ready = "true"
      } else fail()
    }

    const observer = new ResizeObserver(send)
    observer.observe(container, {
      box: "devicePixelContentBoxSize" in ResizeObserverEntry.prototype ? "device-pixel-content-box" : "content-box"
    })
    update.current = send

    return () => {
      observer.disconnect()
      update.current = undefined
      worker.terminate()
      canvas.remove()
    }
  }, [id, files])

  useEffect(() => {
    update.current?.()
  }, [paused, fps, speed, muted])

  return <div className="absolute inset-0" ref={host} />
}
