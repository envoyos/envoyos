/**
 * Device-only files stay out of synchronized preferences. Free each object URL when its track leaves the screen.
 * @stability unstable
 * @since 0.0.1
 */
import { useHomeScope } from "@envoyos/react-host/Preferences"
import { useAtomSet } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { FileInput } from "@envoyos/ui/file-input"
import { useFormat } from "@envoyos/ui/format-provider"
import { IconButton } from "@envoyos/ui/icon-button"
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ImageIcon,
  MusicIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  Trash2Icon
} from "@envoyos/ui/icons"
import { Cause, Exit } from "effect"
import { useEffect, useRef, useState } from "react"

import coast from "../../../wallpapers/thumb/kamakura.webp"
import { loadMediaAtom, saveMediaAtom } from "../atoms/media.ts"
import { column, Invite, WidgetHead } from "../components/WidgetParts.tsx"
import { bounded, type NativeProps } from "./types.ts"

// Device storage fails with the message to show.
function failure(cause: Cause.Cause<string>) {
  const reason = Cause.squash(cause)

  return typeof reason === "string" ? reason : "Can’t access media. Check browser storage."
}

/** @internal */
export function Media(props: NativeProps) {
  const scope = useHomeScope()

  return <Playlist key={JSON.stringify([scope, props.instance, props.sample])} scope={scope} {...props} />
}

function Playlist({ instance, settings, kind, active, sample, scope }: NativeProps & { scope: string }) {
  const photo = kind === "photos"
  const format = useFormat()
  const input = useRef<HTMLInputElement>(null)
  const player = useRef<HTMLAudioElement>(null)
  const [files, set] = useState<Array<File>>([])
  const [index, select] = useState(0)
  const [playing, play] = useState(false)
  const [paused, pause] = useState(false)
  const [busy, wait] = useState(!sample)
  const [error, fail] = useState("")
  const [url, source] = useState("")
  const file = files[index]
  const interval = bounded(settings.interval, 3, 3600, 15)
  const load = useAtomSet(loadMediaAtom(scope)(instance), { mode: "promiseExit" })
  const save = useAtomSet(saveMediaAtom(scope)(instance), { mode: "promiseExit" })

  useEffect(() => {
    if (sample) return

    void load().then((exit) => {
      if (Exit.isFailure(exit) && Cause.hasInterruptsOnly(exit.cause)) return

      if (Exit.isSuccess(exit)) set(exit.value)
      else fail(failure(exit.cause))
      wait(false)
    })
  }, [load, sample])

  useEffect(() => {
    if (!file) return
    const link = URL.createObjectURL(file)
    source(link)

    return () => URL.revokeObjectURL(link)
  }, [file])

  useEffect(() => {
    if (!active) {
      play(false)
      return
    }
    if (!photo || files.length < 2 || sample || paused) return

    const timer = setInterval(() => select((i) => (i + 1) % files.length), interval * 1000)

    return () => clearInterval(timer)
  }, [active, photo, files, interval, sample, paused])

  useEffect(() => {
    const audio = player.current

    if (!audio || !playing || !active || !url) {
      audio?.pause()
      return
    }

    let current = true

    // `play` rejects when the browser refuses the source or autoplay. A pause from the cleanup also rejects it.
    audio.play().catch(() => {
      if (!current) return

      play(false)
      fail("Can’t play this track.")
    })

    return () => {
      current = false
      audio.pause()
    }
  }, [playing, active, url])

  function replace(list: Array<File>) {
    if (sample) return
    if (list.length > 18 || list.reduce((total, f) => total + f.size, 0) > 64 * 1024 * 1024) {
      return fail("Choose up to 18 files totaling " + format.bytes(64 * 1024 * 1024) + ".")
    }
    if (!list.every((f) => photo ? /^image\/(?:webp|avif|png|jpeg)$/.test(f.type) : f.type.startsWith("audio/"))) {
      return fail(photo ? "Choose JPEG, PNG, AVIF or WebP." : "Choose audio files.")
    }

    wait(true)
    play(false)
    fail("")
    void save(list).then((exit) => {
      if (Exit.isFailure(exit) && Cause.hasInterruptsOnly(exit.cause)) return

      if (Exit.isSuccess(exit)) {
        set(list)
        pause(false)
        select(0)
      } else {
        fail(failure(exit.cause))
      }
      wait(false)
    })
  }

  function step(amount: number) {
    if (files.length < 2) return
    fail("")
    select((index + amount + files.length) % files.length)
  }

  if (sample && photo) return <img src={coast} alt="" className="absolute inset-0 size-full object-cover" />

  return (
    // A photo covers the whole tile, past the padding other widgets keep.
    <div className={"group/media " + (photo && file ? "absolute inset-0" : column)}>
      {!sample && (
        <FileInput
          hidden
          multiple
          ref={input}
          aria-label={photo ? "Choose photos" : "Choose tracks"}
          accept={photo ? "image/jpeg,image/png,image/webp,image/avif" : "audio/*"}
          onChange={(e) => {
            if (e.target.files?.length) replace(Array.from(e.target.files))
            e.target.value = ""
          }}
        />
      )}
      {!file && !sample ?
        (
          <>
            <WidgetHead
              icon={photo ? ImageIcon : MusicIcon}
              tone={photo ? "text-sky-500" : "text-pink-500"}
              title={photo ? "Photos" : "Music"}
            />
            <Invite
              icon={photo ? ImageIcon : MusicIcon}
              text={photo ? "Your photos stay on this device." : "Your music stays on this device."}
            >
              <Button size="sm" variant="secondary" disabled={busy} onClick={() => input.current?.click()}>
                <PlusIcon />
                {photo ? "Add photos" : "Add music"}
              </Button>
            </Invite>
          </>
        ) :
        (
          <>
            {photo ?
              (
                <img
                  src={url || undefined}
                  alt={file.name}
                  className="size-full object-cover"
                  onError={() => fail("Can’t display this photo.")}
                />
              ) :
              (
                <>
                  <div className="flex min-w-0 items-center gap-3 narrow:gap-2 tall:min-h-0 tall:flex-1 tall:flex-col tall:items-stretch">
                    <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-linear-to-br from-rose-400 via-pink-500 to-violet-600 text-white shadow-card narrow:size-9 tall:size-auto tall:min-h-0 tall:flex-1 tall:rounded-2xl">
                      <MusicIcon className="size-5 tall:size-[20cqmin]" />
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-medium tall:text-[15px]" title={file?.name}>
                        {file?.name.replace(/\.[^.]+$/, "") ?? "Now playing"}
                      </div>
                      <div className="truncate text-xs opacity-75">
                        {sample ? "Your playlist" : (index + 1) + " of " + files.length}
                      </div>
                    </div>
                  </div>
                  {!sample && (
                    <audio
                      src={url || undefined}
                      preload="metadata"
                      ref={player}
                      onEnded={() => files.length > 1 ? step(1) : play(false)}
                      onError={() => {
                        play(false)
                        fail("Can’t load this track.")
                      }}
                    />
                  )}
                </>
              )}
            <div
              className={photo
                ? "absolute inset-x-2 bottom-2 flex flex-wrap justify-center gap-0.5 rounded-xl bg-black/70 py-0.5 text-white opacity-0 transition-opacity focus-within:opacity-100 group-hover/media:opacity-100 [@media(hover:none)]:opacity-100 [&_button:hover]:bg-white/20 [&_button:hover]:text-white"
                : "flex items-center gap-1"}
            >
              {files.length > 1 && (
                <IconButton className="text-current" aria-label="Previous item" onClick={() => step(-1)}>
                  <ChevronLeftIcon />
                </IconButton>
              )}
              {photo && files.length > 1 && (
                <IconButton
                  className="text-current"
                  aria-label={paused ? "Resume slideshow" : "Pause slideshow"}
                  onClick={() => pause(!paused)}
                >
                  {paused ? <PlayIcon size={15} /> : <PauseIcon size={15} />}
                </IconButton>
              )}
              {!photo && (
                <IconButton
                  className="rounded-full bg-current/10 text-current hover:bg-current/15"
                  aria-label={playing ? "Pause music" : "Play music"}
                  onClick={() => {
                    fail("")
                    play(!playing)
                  }}
                >
                  {playing ? <PauseIcon /> : <PlayIcon className="translate-x-px fill-current" />}
                </IconButton>
              )}
              {files.length > 1 && (
                <IconButton className="text-current" aria-label="Next item" onClick={() => step(1)}>
                  <ChevronRightIcon />
                </IconButton>
              )}
              <IconButton
                className={"text-current " + (photo ? "" : "ms-auto narrow:hidden")}
                aria-label="Replace local files"
                disabled={busy}
                onClick={() => input.current?.click()}
              >
                <PlusIcon size={16} />
              </IconButton>
              <IconButton
                className={"text-current hover:bg-danger/10 hover:text-danger " + (photo ? "" : "narrow:hidden")}
                aria-label="Clear local files"
                disabled={busy}
                onClick={() => replace([])}
              >
                <Trash2Icon size={15} />
              </IconButton>
            </div>
          </>
        )}
      {error && (
        <p
          role="alert"
          className={"text-xs " +
            (photo && file ? "absolute inset-x-2 top-2 rounded-lg bg-black/70 p-2 text-white" : "")}
        >
          {error}
        </p>
      )}
    </div>
  )
}
