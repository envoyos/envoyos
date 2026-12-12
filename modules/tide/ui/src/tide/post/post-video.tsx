import { type MouseEvent, type RefObject, useCallback, useEffect, useMemo, useRef, useState } from "react"

import type { XMedia } from "@envoyos/tide-domain/x/XPost"
import { useHotkeys } from "@tanstack/react-hotkeys"
import { useDebouncedCallback } from "@tanstack/react-pacer/debouncer"
import { useThrottledCallback } from "@tanstack/react-pacer/throttler"
import { PlayIcon, VideoOffIcon } from "lucide-react"
import { useEventListener, useIntersectionObserver } from "usehooks-ts"

import { cn } from "../../lib/cn.ts"
import { clock } from "../time-words.ts"
import { videoSource } from "./media-sources.ts"
import { type Playback, type PlaybackActions, VideoControls } from "./video-controls.tsx"

type Video = Extract<XMedia, { readonly kind: "video" | "gif" }>

type FullscreenVideo = HTMLVideoElement & { readonly webkitEnterFullscreen?: () => void }

const SEEK_STEP = 5

// Where each video was left, for this tab: storage may be blocked (private windows, previews), and then nothing is kept.
const positionKey = (video: Video) => `tide:video:${video.mediaKey}`

const readPosition = (video: Video): number => {
  try {
    return Number(sessionStorage.getItem(positionKey(video)) ?? 0)
  } catch {
    return 0
  }
}

const writePosition = (video: Video, seconds: number | null) => {
  try {
    if (seconds === null) sessionStorage.removeItem(positionKey(video))
    else sessionStorage.setItem(positionKey(video), String(Math.floor(seconds)))
  } catch {
    // Nothing to keep it in; the video starts from the beginning next time.
  }
}

/**
 * A post's video: its poster and length until pressed, then the player. Nothing loads before the press.
 */
export function PostVideo({ video }: { readonly video: Video }) {
  const [pixels, setPixels] = useState<number | null>(null)
  const start = useCallback((event: MouseEvent<HTMLButtonElement>) => {
    setPixels(event.currentTarget.clientWidth * window.devicePixelRatio)
  }, [])

  if (pixels !== null) {
    return <VideoPlayer video={video} pixels={pixels} />
  }
  return (
    <button
      type="button"
      onClick={start}
      aria-label={`Play video${video.durationMs === null ? "" : `, ${clock(video.durationMs / 1000)}`}`}
      className="group/poster relative size-full outline-none focus-visible:shadow-[inset_0_0_0_3px_var(--color-accent)]"
    >
      <img
        src={video.posterUrl}
        alt=""
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        className="size-full object-cover"
      />
      <span className="absolute inset-0 grid place-items-center">
        <span className="grid size-[60px] place-items-center rounded-full bg-accent text-white shadow-[0_0_0_4px_#fff] transition-[scale,background-color] duration-150 ease-quick-out group-hover/poster:bg-accent-600 group-active/poster:scale-96 motion-reduce:transition-none">
          <PlayIcon aria-hidden="true" className="size-7 translate-x-0.5 fill-current" strokeWidth={1.5} />
        </span>
      </span>
      {video.durationMs === null ?
        null :
        (
          <span className="absolute bottom-2 left-2 rounded-[5px] bg-black/70 px-1.5 py-0.5 text-[12px] leading-4 font-semibold text-white tabular">
            {clock(video.durationMs / 1000)}
          </span>
        )}
    </button>
  )
}

const bufferedEnd = (element: HTMLVideoElement): number => {
  const ranges = element.buffered
  for (let index = 0; index < ranges.length; index++) {
    if (ranges.start(index) <= element.currentTime && element.currentTime <= ranges.end(index)) {
      return ranges.end(index)
    }
  }
  return ranges.length > 0 ? ranges.end(ranges.length - 1) : 0
}

/**
 * The player: the best MP4 for its width and the screen's density, or the HLS playlist through `hls.js` (loaded only
 * then) where the browser can't play it natively. It pauses when scrolled out of view (unless in picture-in-picture),
 * takes Space or K, the arrows, M and F while focus is inside it, and picks up where the video was left in this tab.
 */
function VideoPlayer({ video, pixels }: { readonly video: Video; readonly pixels: number }) {
  // Reassigning src interrupts playback even when a feed refresh returns the same URL.
  const source = useMemo(() => videoSource(video.variants, pixels), [video.variants, pixels])
  const url = source?.url
  const kind = source?.kind
  const frame = useRef<HTMLDivElement>(null)
  const element = useRef<HTMLVideoElement>(null)
  const page = useRef<Document>(document)
  const [failed, setFailed] = useState(false)
  const [awake, setAwake] = useState(true)
  const [playback, setPlayback] = useState<Playback>({
    playing: false,
    time: 0,
    duration: video.durationMs === null ? 0 : video.durationMs / 1000,
    buffered: 0,
    muted: false,
    volume: 1,
    fullscreen: false
  })

  useEffect(() => {
    const player = element.current
    if (player === null || url === undefined) {
      return undefined
    }
    if (kind === "mp4" || player.canPlayType("application/vnd.apple.mpegurl") !== "") {
      player.src = url
      return undefined
    }
    let cancelled = false
    let detach: (() => void) | undefined
    void import("hls.js").then(({ default: Hls }) => {
      if (cancelled) {
        return
      }
      if (!Hls.isSupported()) {
        setFailed(true)
        return
      }
      const hls = new Hls()
      hls.on(Hls.Events.ERROR, (_, data) => {
        if (data.fatal) {
          setFailed(true)
        }
      })
      hls.loadSource(url)
      hls.attachMedia(player)
      detach = () => hls.destroy()
    })
    return () => {
      cancelled = true
      detach?.()
    }
  }, [kind, url])

  const read = useCallback(() => {
    const player = element.current
    if (player === null) {
      return
    }
    setPlayback((current) => ({
      ...current,
      playing: !player.paused && !player.ended,
      time: player.currentTime,
      duration: Number.isFinite(player.duration) ? player.duration : current.duration,
      buffered: bufferedEnd(player),
      muted: player.muted,
      volume: player.volume
    }))
  }, [])
  const fail = useCallback(() => setFailed(true), [])

  const resume = useCallback(() => {
    const player = element.current
    const at = readPosition(video)
    // A position in the last seconds would only replay the end.
    if (player !== null && at > 1 && at < player.duration - 2) player.currentTime = at
  }, [video])
  const remember = useCallback(() => {
    const player = element.current
    if (player !== null && player.currentTime > 0) writePosition(video, player.ended ? null : player.currentTime)
  }, [video])
  const rememberNow = useThrottledCallback(remember, { wait: 1000 })
  // usehooks-ts predates React 19's nullable refs; the listener waits for the element either way.
  const media = element as RefObject<HTMLVideoElement>
  useEventListener("play", read, media)
  useEventListener("pause", read, media)
  useEventListener("ended", read, media)
  useEventListener("timeupdate", read, media)
  useEventListener("timeupdate", rememberNow, media)
  useEventListener("pause", remember, media)
  useEventListener("ended", remember, media)
  useEventListener("loadedmetadata", resume, media)
  useEventListener("progress", read, media)
  useEventListener("durationchange", read, media)
  useEventListener("volumechange", read, media)
  useEventListener("error", fail, media)
  useEventListener(
    "fullscreenchange",
    useCallback(() => {
      setPlayback((current) => ({ ...current, fullscreen: document.fullscreenElement === frame.current }))
    }, []),
    page
  )

  const { ref: watch, isIntersecting } = useIntersectionObserver({ threshold: 0.2, initialIsIntersecting: true })
  useEffect(() => {
    const player = element.current
    if (!isIntersecting && player !== null && document.pictureInPictureElement !== player) {
      player.pause()
    }
  }, [isIntersecting])

  const rest = useDebouncedCallback(() => setAwake(false), { wait: 2500 })
  const wake = useCallback(() => {
    setAwake(true)
    rest()
  }, [rest])

  const actions = useMemo<PlaybackActions>(() => {
    const player = () => element.current
    return {
      toggle: () => {
        const current = player()
        if (current === null) {
          return
        }
        if (current.paused || current.ended) {
          // A rejected earlier play must not pause a newer one.
          current.play().catch(read)
        } else {
          current.pause()
        }
      },
      seek: (seconds) => {
        const current = player()
        if (current !== null) {
          current.currentTime = Math.max(
            0,
            Math.min(seconds, Number.isFinite(current.duration) ? current.duration : seconds)
          )
        }
      },
      toggleMute: () => {
        const current = player()
        if (current === null) {
          return
        }
        current.muted = !current.muted && current.volume > 0
        if (!current.muted && current.volume === 0) {
          current.volume = 1
        }
      },
      setVolume: (volume) => {
        const current = player()
        if (current !== null) {
          current.volume = volume
          current.muted = volume === 0
        }
      },
      toggleFullscreen: () => {
        const box = frame.current
        const current = player() as FullscreenVideo | null
        if (document.fullscreenElement !== null) {
          void document.exitFullscreen()
        } else if (box !== null && document.fullscreenEnabled) {
          void box.requestFullscreen()
        } else {
          // iPhone Safari has no element fullscreen, only the video's own.
          current?.webkitEnterFullscreen?.()
        }
      },
      ...(document.pictureInPictureEnabled ?
        {
          togglePictureInPicture: () => {
            const current = player()
            if (document.pictureInPictureElement === current) {
              void document.exitPictureInPicture()
            } else {
              void current?.requestPictureInPicture()
            }
          }
        } :
        {})
    }
  }, [read])

  useHotkeys(
    [
      { hotkey: "Space", callback: actions.toggle },
      { hotkey: "K", callback: actions.toggle },
      { hotkey: "ArrowLeft", callback: () => actions.seek((element.current?.currentTime ?? 0) - SEEK_STEP) },
      { hotkey: "ArrowRight", callback: () => actions.seek((element.current?.currentTime ?? 0) + SEEK_STEP) },
      { hotkey: "M", callback: actions.toggleMute },
      { hotkey: "F", callback: actions.toggleFullscreen }
    ],
    { target: frame }
  )

  const setFrame = useCallback((node: HTMLDivElement | null) => {
    frame.current = node
    watch(node)
  }, [watch])

  if (failed || source === null) {
    return (
      <div className="grid size-full place-items-center bg-bg-3 text-icon">
        <VideoOffIcon aria-hidden="true" className="size-5" strokeWidth={1.75} />
        <span className="sr-only">Video unavailable</span>
      </div>
    )
  }

  const visible = awake || !playback.playing
  return (
    <div
      ref={setFrame}
      onPointerMove={wake}
      onPointerDown={wake}
      onFocus={wake}
      className="group/video relative size-full bg-black"
    >
      {/* X sends no caption tracks with a post's video. */}
      {/* oxlint-disable-next-line jsx-a11y/media-has-caption */}
      <video
        ref={element}
        poster={video.posterUrl}
        autoPlay
        playsInline
        aria-label={video.altText ?? "Video"}
        className="size-full object-contain"
      />
      {/* A press on the picture plays or pauses, as on X; the bar's button is the same action for the keyboard. */}
      <button
        type="button"
        tabIndex={-1}
        aria-hidden="true"
        onClick={actions.toggle}
        className="absolute inset-0 size-full cursor-pointer outline-none"
      />
      <VideoControls
        playback={playback}
        actions={actions}
        className={cn(
          "absolute inset-x-0 bottom-0 transition-opacity duration-200 ease-quick-out focus-within:opacity-100",
          visible ? "opacity-100" : "pointer-events-none opacity-0"
        )}
      />
    </div>
  )
}
