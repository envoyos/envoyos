/**
 * Mount the opaque wallpaper player and deliver only its files and playback preferences.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Values } from "@envoyos/protocol/Wallpaper"
import { wallpaperFrame } from "@envoyos/protocol/WallpaperFrame"
import { useEffect, useEffectEvent, useRef } from "react"

interface Props {
  readonly images: ReadonlyArray<string>
  readonly files: ReadonlyMap<string, Blob>
  readonly entry: string
  readonly settings: Values
  readonly paused: boolean
  readonly fps: number
  readonly dark: boolean
  readonly speed: number
  readonly onError: () => void
}

/** @internal */
export function WebWallpaper({ files, images, entry, settings, paused, fps, dark, speed, onError }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const bridge = useRef<MessagePort | undefined>(undefined)
  const fail = useEffectEvent(onError)
  const options = useEffectEvent(() => ({
    settings,
    images,
    paused,
    fps,
    dark,
    speed
  }))

  useEffect(() => {
    const container = host.current
    if (!container) return

    const frame = document.createElement("iframe")
    const { port1, port2 } = new MessageChannel()

    function stop() {
      clearTimeout(timeout)
      bridge.current = undefined
      frame.remove()
      port1.close()
      port2.close()
    }

    function fallback() {
      stop()
      fail()
    }

    const timeout = window.setTimeout(fallback, 10000)
    frame.sandbox.add("allow-scripts")
    frame.inert = true
    frame.tabIndex = -1
    frame.referrerPolicy = "no-referrer"
    frame.className = "block size-full border-0"
    frame.srcdoc = wallpaperFrame
    frame.onerror = fallback
    frame.onload = () => {
      frame.onload = fallback
      bridge.current = port1
      frame.contentWindow?.postMessage({ files, entry, options: options() }, "*", [port2])
    }

    port1.onmessage = ({ data }) => {
      if (data === "ready") clearTimeout(timeout)
      if (data === "error") fallback()
    }

    container.append(frame)

    return stop
  }, [files, entry])

  useEffect(() => {
    bridge.current?.postMessage(options())
  }, [settings, paused, fps, dark, speed])

  return <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden" ref={host} />
}
