/**
 * Edit local soundtrack files and cues together so exports never refer to a missing track.
 * @stability unstable
 * @since 0.0.1
 */
import { audioPath, maxTracks, type Track } from "@envoyos/protocol/Wallpaper"
import { Button } from "@envoyos/ui/button"
import { FileInput } from "@envoyos/ui/file-input"
import { PlusIcon, Trash2Icon } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { NumberInput } from "@envoyos/ui/number-input"
import { SettingsList } from "@envoyos/ui/settings-list"
import { Effect } from "effect"
import { useRef, useState } from "react"

import { Choice } from "../../../components/Choice.tsx"
import { soundtrack } from "../../home/model/soundtrack.ts"
import type { Card, Preferences } from "../model/catalog.ts"
import { archive } from "../model/packages.ts"
import type { Artwork } from "../model/storage.ts"
import { Level, VolumeRows } from "./Volume.tsx"

const modes = ["Once", "Loop", "Repeat"].map((value) => ({ label: value, value }))

function Cue({ track, update, remove }: { track: Track; update: (next: Track) => void; remove: () => void }) {
  const { repeat, ...rest } = track

  return (
    <div className="space-y-3 rounded-xl border border-hairline p-3">
      <div className="flex items-center gap-1">
        <Input
          aria-label="Track name"
          value={track.label}
          maxLength={96}
          onChange={(event) => update({ ...track, label: event.target.value })}
        />
        <Button variant="ghost" size="icon-lg" aria-label={"Remove " + track.label} onClick={remove}>
          <Trash2Icon />
        </Button>
      </div>
      <Level label="Volume" value={track.volume} change={(volume) => update({ ...track, volume })} />
      <div className="flex items-center justify-between gap-3">
        Playback
        <Choice
          label="Track playback"
          value={track.loop ? "Loop" : repeat ? "Repeat" : "Once"}
          options={modes}
          onValueChange={(next) =>
            update({ ...rest, loop: next === "Loop", ...next === "Repeat" ? { repeat: 30 } : {} })}
        />
      </div>
      <div className="flex items-center justify-between gap-3">
        Start at
        <NumberInput
          aria-label="Start at"
          className="max-w-40"
          unit="s"
          value={track.at}
          min={0}
          max={86400}
          step={.25}
          onValueChange={(at) => update({ ...track, at: at ?? 0 })}
        />
      </div>
      {repeat !== undefined && (
        <div className="flex items-center justify-between gap-3">
          Every
          <NumberInput
            aria-label="Repeat every"
            className="max-w-40"
            unit="s"
            min={.25}
            max={86400}
            value={repeat}
            step={.25}
            onValueChange={(value) => update({ ...track, repeat: value ?? .25 })}
          />
        </div>
      )}
    </div>
  )
}

function Tracks({ item, library }: { item: Artwork; library: Preferences["library"] }) {
  const input = useRef<HTMLInputElement>(null)
  const [draft, edit] = useState<ReadonlyArray<Track>>()
  const [added, add] = useState(new Map<string, File>())
  const [error, report] = useState("")
  const tracks = draft ?? item.manifest.soundtrack ?? []

  function attach(files: Array<File>) {
    if (files.length + tracks.length > maxTracks) return report("Choose up to 12 tracks.")
    if (files.some((file) => !audioPath.test(file.name))) return report("Choose MP3, WAV, OGG, M4A, AAC or Opus.")

    const next = new Map(added)
    const sounds = files.map((file) => {
      const entry = "audio-" + crypto.randomUUID() + file.name.slice(file.name.lastIndexOf("."))
      next.set(entry, file)

      return { label: file.name.replace(audioPath, "").slice(0, 96) || "Sound", entry, volume: .5, at: 0, loop: true }
    })

    report("")
    add(next)
    edit([...tracks, ...sounds])
  }

  function reset() {
    edit(undefined)
    add(new Map())
    report("")
  }

  function save() {
    const files = new Map(item.files)

    for (const { entry } of item.manifest.soundtrack ?? []) {
      // A web package can also reference the original audio directly from its HTML.
      if (item.manifest.type === "web" && !/^audio-[a-f0-9-]{36}\./.test(entry)) continue
      if (!tracks.some((track) => track.entry === entry)) files.delete(entry)
    }
    for (const [entry, file] of added) {
      if (tracks.some((track) => track.entry === entry)) files.set(entry, file)
    }

    const next = { ...item, files, manifest: { ...item.manifest, soundtrack: tracks } }
    library.run(Effect.gen(function*() {
      yield* archive(next)
      yield* library.store(next)
      reset()
    }))
  }

  return (
    <>
      {tracks.map((track, index) => (
        <Cue
          key={track.entry + index}
          track={track}
          update={(next) => edit(tracks.map((current, i) => index === i ? next : current))}
          remove={() => edit(tracks.filter((_, i) => i !== index))}
        />
      ))}
      <FileInput
        hidden
        multiple
        ref={input}
        aria-label="Add audio files"
        accept=".mp3,.wav,.ogg,.m4a,.aac,.opus"
        onChange={(event) => {
          if (event.target.files?.length) attach([...event.target.files])
          event.target.value = ""
        }}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button disabled={library.busy || tracks.length >= maxTracks} onClick={() => input.current?.click()}>
          <PlusIcon />Add sound
        </Button>
        {draft && (
          <>
            <Button
              variant="primary"
              disabled={library.busy || tracks.some((track) => !track.label.trim())}
              onClick={save}
            >
              Save audio
            </Button>
            <Button variant="ghost" disabled={library.busy} onClick={reset}>Cancel</Button>
          </>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
    </>
  )
}

/** @internal */
export function SoundEditor({ card, prefs: p }: { card: Card; prefs: Preferences }) {
  const item = card.custom
  const tracks = item ? item.manifest.soundtrack ?? [] : soundtrack(card.original?.id)
  const { sound } = p

  if (!item && (!card.original?.files || !tracks.length)) return null

  return (
    <section aria-label="Sound" className="space-y-3 text-xs">
      <SettingsList>
        <VolumeRows prefs={p} />
      </SettingsList>
      {item && !item.remote ? <Tracks item={item} library={p.library} /> : (
        <>
          {tracks.map((track, index) => {
            const key = card.id + "/" + index

            return (
              <Level
                key={key}
                label={track.label}
                value={sound.levels[key] ?? track.volume}
                change={(level) => sound.mix((previous) => ({ ...previous, [key]: level }))}
              />
            )
          })}
          <p className="text-fg-muted">Duplicate this wallpaper to edit its soundtrack.</p>
        </>
      )}
    </section>
  )
}
