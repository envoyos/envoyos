/**
 * Mount a package in an opaque frame with only its own files and preferences.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Values } from "@envoyos/protocol/Wallpaper"
import { wallpaperFrame, widgetFrame } from "@envoyos/protocol/WallpaperFrame"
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
export function WebWallpaper(
  { files, images, entry, settings, paused, fps, dark, speed, onError, title, size }: Props & {
    title?: string
    size?: string
  }
) {
  const host = useRef<HTMLDivElement>(null)
  const bridge = useRef<MessagePort | undefined>(undefined)
  const fail = useEffectEvent(onError)
  const options = useEffectEvent(() => ({
    settings,
    images,
    paused,
    fps,
    dark,
    speed,
    size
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
    if (title) {
      frame.title = title
      frame.allow =
        "camera 'none'; microphone 'none'; geolocation 'none'; clipboard-read 'none'; clipboard-write 'none'; autoplay 'none'; fullscreen 'none'"
    } else {
      frame.inert = true
      frame.tabIndex = -1
    }
    frame.referrerPolicy = "no-referrer"
    frame.className = "block size-full border-0"
    frame.srcdoc = title ? widgetFrame : wallpaperFrame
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
  }, [files, entry, title])

  useEffect(() => {
    bridge.current?.postMessage(options())
  }, [settings, paused, fps, dark, speed, size])

  if (title) return <div className="size-full overflow-hidden" ref={host} />

  return <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden" ref={host} />
}
