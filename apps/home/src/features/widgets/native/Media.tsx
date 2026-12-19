/**
 * Device-only files stay out of synchronized preferences. Free each object URL when its track leaves the screen.
 * @stability unstable
 * @since 0.0.1
 */
import { useHomeScope } from "@envoyos/react-host/Preferences"
import { Button } from "@envoyos/ui/button"
import { FileInput } from "@envoyos/ui/file-input"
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
import { Effect, Fiber } from "effect"
import { useEffect, useRef, useState } from "react"

import coast from "../../../wallpapers/thumb/kamakura.webp"
import { bounded, type NativeProps } from "./types.ts"

function mediaStore<A>(scope: string, mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<A>) {
  return Effect.callback<A, string>((resume) => {
    const fail = () => resume(Effect.fail("Can’t access media. Check browser storage."))
    let db: IDBOpenDBRequest

    try {
      db = indexedDB.open("home.widgetMedia." + scope, 1)
    } catch {
      return fail()
    }

    db.onerror = fail
    db.onupgradeneeded = () => db.result.createObjectStore("media")
    db.onsuccess = () => {
      const browser = db.result
      try {
        const transaction = browser.transaction("media", mode)
        const result = run(transaction.objectStore("media"))
        transaction.oncomplete = () => resume(Effect.succeed(result.result))
        transaction.onabort = fail
      } catch {
        fail()
      } finally {
        browser.close()
      }
    }
  })
}

/** @internal */
export const removeNativeMedia = (scope: string, instance: string) =>
  mediaStore(scope, "readwrite", (store) => store.delete(instance))

/** @internal */
export function Media(props: NativeProps) {
  const scope = useHomeScope()

  return <Playlist key={JSON.stringify([scope, props.instance, props.sample])} scope={scope} {...props} />
}

function Playlist({ instance, settings, kind, active, sample, scope }: NativeProps & { scope: string }) {
  const photo = kind === "photos"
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

  useEffect(() => {
    if (sample) return
    const task = Effect.runFork(
      mediaStore(scope, "readonly", (store): IDBRequest<Array<File> | undefined> => store.get(instance)).pipe(
        Effect.match({
          onFailure: fail,
          onSuccess: (list) => set(list ?? [])
        }),
        Effect.tap(() => Effect.sync(() => wait(false)))
      )
    )

    return () => {
      Effect.runFork(Fiber.interrupt(task))
    }
  }, [scope, instance, sample])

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
    const task = Effect.runFork(
      Effect.tryPromise(() => audio.play()).pipe(Effect.catch(() => Effect.sync(() => {
        play(false)
        fail("Can’t play this track.")
      })))
    )

    return () => {
      Effect.runFork(Fiber.interrupt(task))
      audio.pause()
    }
  }, [playing, active, url])

  function replace(list: Array<File>) {
    if (sample) return
    if (list.length > 18 || list.reduce((total, f) => total + f.size, 0) > 64 * 1024 * 1024) {
      return fail("Choose up to 18 files totaling 64 MiB.")
    }
    if (!list.every((f) => photo ? /^image\/(?:webp|avif|png|jpeg)$/.test(f.type) : f.type.startsWith("audio/"))) {
      return fail(photo ? "Choose JPEG, PNG, AVIF or WebP." : "Choose audio files.")
    }

    wait(true)
    play(false)
    fail("")
    const write = list.length
      ? mediaStore(scope, "readwrite", (store) => store.put(list, instance)).pipe(Effect.asVoid)
      : removeNativeMedia(scope, instance)
    Effect.runFork(write.pipe(
      Effect.match({
        onFailure: fail,
        onSuccess: () => {
          set(list)
          pause(false)
          select(0)
        }
      }),
      Effect.tap(() => Effect.sync(() => wait(false)))
    ))
  }

  function step(amount: number) {
    if (files.length < 2) return
    fail("")
    select((index + amount + files.length) % files.length)
  }

  if (sample && photo) return <img src={coast} alt="" className="size-full rounded-[10px] object-cover" />

  return (
    <div className="group/media relative flex size-full flex-col justify-center-safe gap-2">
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
          <div className="grid justify-items-center gap-2">
            {photo
              ? <ImageIcon size={26} className="text-sky-500" />
              : <MusicIcon size={22} className="text-pink-500" />}
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => input.current?.click()}>
              <PlusIcon />
              {photo ? "Add photos" : "Add music"}
            </Button>
            <p className="text-center text-[11px] opacity-75">Only on this device</p>
          </div>
        ) :
        (
          <>
            {photo ?
              (
                <img
                  src={url || undefined}
                  alt={file.name}
                  className="size-full rounded-[10px] object-cover"
                  onError={() => fail("Can’t display this photo.")}
                />
              ) :
              (
                <>
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-linear-to-br from-rose-400 via-pink-500 to-violet-600 text-white shadow-card">
                      <MusicIcon size={18} />
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-medium" title={file?.name}>
                        {file?.name ?? "Now playing"}
                      </div>
                      <div className="text-[11px] opacity-70">
                        {sample ? "Local playlist" : (index + 1) + " of " + files.length}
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
                ? "absolute inset-x-1 bottom-1 flex flex-wrap justify-center gap-0.5 rounded-lg bg-black/70 py-0.5 text-white opacity-0 transition-opacity focus-within:opacity-100 group-hover/media:opacity-100 [@media(hover:none)]:opacity-100 [&_button:hover]:bg-white/20 [&_button:hover]:text-white"
                : "flex flex-wrap items-center justify-center gap-1"}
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
                className="text-current"
                aria-label="Replace local files"
                disabled={busy}
                onClick={() => input.current?.click()}
              >
                <PlusIcon size={16} />
              </IconButton>
              <IconButton
                className="text-current hover:bg-danger/10 hover:text-danger"
                aria-label="Clear local files"
                disabled={busy}
                onClick={() => replace([])}
              >
                <Trash2Icon size={15} />
              </IconButton>
            </div>
          </>
        )}
      {error && <p role="alert" className="text-xs">{error}</p>}
    </div>
  )
}
