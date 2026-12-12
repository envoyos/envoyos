import { type ReactNode, useCallback, useMemo } from "react"

import { Slider as SliderRoot, SliderControl, SliderIndicator, SliderThumb, SliderTrack } from "@ui-sdk/react/slider"
import {
  MaximizeIcon,
  MinimizeIcon,
  PauseIcon,
  PictureInPicture2Icon,
  PlayIcon,
  Volume1Icon,
  Volume2Icon,
  VolumeXIcon
} from "lucide-react"
import { AnimatePresence, motion } from "motion/react"

import { cn } from "@envoyos/ui/lib/cn"
import { clock } from "../time-words.ts"

/** What the controls show, read from the video element's events. */
export interface Playback {
  readonly playing: boolean
  readonly time: number
  readonly duration: number
  /** The end of the buffered range around the playhead, in seconds. */
  readonly buffered: number
  readonly muted: boolean
  readonly volume: number
  readonly fullscreen: boolean
}

export interface PlaybackActions {
  readonly toggle: () => void
  readonly seek: (seconds: number) => void
  readonly toggleMute: () => void
  readonly setVolume: (volume: number) => void
  readonly toggleFullscreen: () => void
  /** Left out where the browser has no picture-in-picture. */
  readonly togglePictureInPicture?: () => void
}

const SWAP = {
  initial: { opacity: 0, scale: 0.25, filter: "blur(4px)" },
  animate: { opacity: 1, scale: 1, filter: "blur(0px)" },
  exit: { opacity: 0, scale: 0.25, filter: "blur(4px)" },
  transition: { type: "spring", duration: 0.3, bounce: 0 }
} as const

const SECONDS = { style: "unit", unit: "second", maximumFractionDigits: 0 } as const
const PERCENT = { style: "percent" } as const

function ControlButton({
  label,
  onClick,
  pressed,
  className,
  children
}: {
  readonly label: string
  readonly onClick: () => void
  readonly pressed?: boolean
  readonly className?: string
  readonly children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      {...(pressed === undefined ? {} : { "aria-pressed": pressed })}
      onClick={onClick}
      className={cn(
        "relative grid size-8 shrink-0 place-items-center rounded-full text-white transition-[background-color,scale] duration-150 ease-quick-out outline-none hover:bg-white/15 focus-visible:shadow-[0_0_0_2px_#fff] enabled:active:scale-90 [&_svg]:size-[18px] pointer-coarse:before:absolute pointer-coarse:before:-inset-1.5",
        className
      )}
    >
      {children}
    </button>
  )
}

function SwapIcon({ id, children }: { readonly id: string; readonly children: ReactNode }) {
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.span key={id} {...SWAP} className="grid place-items-center">
        {children}
      </motion.span>
    </AnimatePresence>
  )
}

/**
 * A player's bar over the bottom of the video: the scrubber with what has buffered behind the playhead, then play,
 * sound, the time, picture-in-picture and fullscreen. Light on a dark scrim, so it reads on any frame.
 */
export function VideoControls({
  playback,
  actions,
  className
}: {
  readonly playback: Playback
  readonly actions: PlaybackActions
  readonly className?: string
}) {
  const { playing, time, duration, buffered, muted, volume, fullscreen } = playback
  const seek = useCallback((value: number | ReadonlyArray<number>) => {
    actions.seek(typeof value === "number" ? value : value[0] ?? 0)
  }, [actions])
  const changeVolume = useCallback((value: number | ReadonlyArray<number>) => {
    actions.setVolume(typeof value === "number" ? value : value[0] ?? 0)
  }, [actions])
  const silent = muted || volume === 0
  const span = duration > 0 ? duration : 1
  const bufferedWidth = useMemo(() => ({ width: `${Math.min(100, (buffered / span) * 100)}%` }), [buffered, span])

  return (
    <div
      className={cn(
        "@container flex flex-col gap-1 bg-[linear-gradient(to_top,rgb(0_0_0/0.72),rgb(0_0_0/0.36)_60%,transparent)] px-2.5 pt-8 pb-1.5",
        className
      )}
    >
      <SliderRoot
        value={Math.min(time, span)}
        min={0}
        max={span}
        step={0.1}
        largeStep={5}
        format={SECONDS}
        onValueChange={seek}
        disabled={duration === 0}
        className="group/scrub w-full touch-none select-none"
      >
        <SliderControl className="flex h-5 items-center px-1">
          <SliderTrack className="relative h-1 w-full rounded-full bg-white/25 transition-[height] duration-150 ease-quick-out group-hover/scrub:h-1.5">
            <span
              aria-hidden="true"
              className="absolute inset-y-0 left-0 rounded-full bg-white/35"
              style={bufferedWidth}
            />
            <SliderIndicator className="absolute h-full rounded-full bg-white" />
            <SliderThumb
              aria-label="Seek"
              className="size-3 rounded-full bg-white shadow-[0_1px_3px_rgb(0_0_0/0.4)] transition-[scale] duration-150 ease-quick-out outline-none group-hover/scrub:scale-125 focus-visible:shadow-[0_0_0_3px_rgb(255_255_255/0.5)] data-dragging:scale-150"
            />
          </SliderTrack>
        </SliderControl>
      </SliderRoot>

      <div className="flex items-center gap-1">
        <ControlButton label={playing ? "Pause" : "Play"} onClick={actions.toggle}>
          <SwapIcon id={playing ? "pause" : "play"}>
            {playing ?
              <PauseIcon aria-hidden="true" className="fill-current" /> :
              <PlayIcon aria-hidden="true" className="translate-x-px fill-current" />}
          </SwapIcon>
        </ControlButton>

        <div className="group/volume flex items-center">
          <ControlButton label={silent ? "Unmute" : "Mute"} onClick={actions.toggleMute} pressed={silent}>
            <SwapIcon id={silent ? "muted" : volume < 0.5 ? "low" : "high"}>
              {silent ?
                <VolumeXIcon aria-hidden="true" /> :
                volume < 0.5 ?
                <Volume1Icon aria-hidden="true" /> :
                <Volume2Icon aria-hidden="true" />}
            </SwapIcon>
          </ControlButton>
          {/* Phones set the volume with their own buttons. */}
          <SliderRoot
            value={silent ? 0 : volume}
            min={0}
            max={1}
            step={0.05}
            format={PERCENT}
            onValueChange={changeVolume}
            className="w-16 touch-none px-1.5 select-none pointer-coarse:hidden @max-[22rem]:hidden"
          >
            <SliderControl className="flex h-6 items-center">
              <SliderTrack className="relative h-1 w-full rounded-full bg-white/25">
                <SliderIndicator className="absolute h-full rounded-full bg-white" />
                <SliderThumb
                  aria-label="Volume"
                  className="size-2.5 rounded-full bg-white outline-none focus-visible:shadow-[0_0_0_3px_rgb(255_255_255/0.5)]"
                />
              </SliderTrack>
            </SliderControl>
          </SliderRoot>
        </div>

        <span className="ms-1 text-[12px] leading-4 font-medium whitespace-nowrap text-white tabular">
          {clock(time)}
          <span className="text-white/75">{` / ${clock(duration)}`}</span>
        </span>

        <span className="flex-1" />

        {actions.togglePictureInPicture === undefined ?
          null :
          (
            <ControlButton
              label="Picture in picture"
              onClick={actions.togglePictureInPicture}
              className="@max-[16rem]:hidden"
            >
              <PictureInPicture2Icon aria-hidden="true" />
            </ControlButton>
          )}
        <ControlButton label={fullscreen ? "Exit full screen" : "Full screen"} onClick={actions.toggleFullscreen}>
          <SwapIcon id={fullscreen ? "exit" : "enter"}>
            {fullscreen ? <MinimizeIcon aria-hidden="true" /> : <MaximizeIcon aria-hidden="true" />}
          </SwapIcon>
        </ControlButton>
      </div>
    </div>
  )
}
