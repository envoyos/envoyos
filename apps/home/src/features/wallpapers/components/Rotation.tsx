/**
 * Choose which named wallpapers to show on a theme change, at a time or in a playlist.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { ClockIcon, XIcon } from "@envoyos/ui/icons"
import { Switch } from "@envoyos/ui/switch"
import { useState } from "react"

import type { Card, Preferences } from "../model/catalog.ts"
import { Thumbnail } from "./Media.tsx"

const input = "h-8 min-w-0 rounded-lg border border-hairline bg-field px-2 text-xs"

/** @internal */
export function Rotation({ prefs: p, cards }: { prefs: Preferences; cards: ReadonlyArray<Card> }) {
  const { rotation: r, changeRotation: change } = p
  const [time, setTime] = useState("08:00")
  const [entry, setEntry] = useState(cards[0]!.id)
  const choices = cards.filter((card) => card.custom?.manifest.type !== "web" || card.custom.trusted)
  const options = choices.map((card) => <option key={card.id} value={card.id}>{card.name}</option>)
  const [mode, setMode] = useState(["Playlist", "Schedule", "Adaptive", "Daily"].includes(p.mode) ? p.mode : "Playlist")
  const playlist = r.playlist.filter((id) => choices.some((card) => card.id === id))
  const valid = mode === "Playlist" ? playlist.length > 0 : mode === "Schedule" ? r.schedule.length > 0 : true

  return (
    <div className="space-y-4 p-5">
      <div className="flex flex-wrap gap-1">
        {["Playlist", "Schedule", "Adaptive", "Daily"].map((option) => (
          <Button
            key={option}
            variant={mode === option ? "secondary" : "ghost"}
            aria-pressed={mode === option}
            onClick={() => setMode(option)}
          >
            {option}
          </Button>
        ))}
      </div>
      {mode === "Playlist" && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2">
              Change every<select
                aria-label="Change every"
                className={input}
                value={r.interval}
                onChange={(event) => change({ interval: Number(event.target.value) })}
              >
                {[1, 5, 15, 30, 60, 180, 360, 1440].map((minutes) => (
                  <option key={minutes} value={minutes}>{minutes < 60 ? minutes + " min" : minutes / 60 + " h"}</option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2">
              Shuffle<Switch checked={r.random} onCheckedChange={(random) => change({ random })} />
            </label>
          </div>
          <p className="text-xs text-fg-muted">Select wallpapers in playback order.</p>
          <div className="grid grid-cols-2 gap-3 @md:grid-cols-3 @4xl:grid-cols-4">
            {choices.map((card) => {
              const position = playlist.indexOf(card.id)

              return (
                <button
                  key={card.id}
                  aria-pressed={position !== -1}
                  className="min-w-0 text-left text-xs"
                  onClick={() =>
                    change({
                      playlist: position === -1 ? [...playlist, card.id] : playlist.filter((id) => id !== card.id)
                    })}
                >
                  <div
                    className={"relative mb-1.5 aspect-video overflow-hidden rounded-lg " +
                      (position === -1 ? "" : "ring-2 ring-accent-solid ring-offset-2 ring-offset-panel")}
                  >
                    <Thumbnail card={card} />
                    {position !== -1 && (
                      <span className="absolute left-2 top-2 grid size-5 place-items-center rounded-full bg-accent-solid text-white">
                        {position + 1}
                      </span>
                    )}
                  </div>
                  <div className="truncate">{card.name}</div>
                </button>
              )
            })}
          </div>
        </>
      )}
      {mode === "Adaptive" && (
        <div className="grid gap-3">
          {["Light", "Dark"].map((label) => (
            <label key={label} className="grid grid-cols-[64px_1fr] items-center">
              {label}
              <select
                className={input}
                value={label === "Dark" ? r.dark : p.wall}
                onChange={(event) =>
                  label === "Dark" ? change({ dark: event.target.value }) : p.choose(event.target.value)}
              >
                {options}
              </select>
            </label>
          ))}
        </div>
      )}
      {mode === "Schedule" && (
        <>
          <div className="flex flex-wrap gap-2">
            <input
              type="time"
              aria-label="Local time"
              value={time}
              className={input}
              onChange={(event) => setTime(event.target.value)}
            />
            <select
              aria-label="Scheduled wallpaper"
              value={entry}
              onChange={(event) => setEntry(event.target.value)}
              className={input + " flex-1"}
            >
              {options}
            </select>
            <Button
              disabled={!time}
              onClick={() =>
                change({
                  schedule: [...r.schedule.filter((slot) => slot.at !== time), { at: time, entry }].sort((a, b) =>
                    a.at.localeCompare(b.at)
                  )
                })}
            >
              Set time
            </Button>
          </div>
          {r.schedule.map((slot) => (
            <div className="flex items-center gap-3 border-t border-hairline pt-3" key={slot.at}>
              <ClockIcon />
              {slot.at}
              <span className="flex-1 truncate">
                {cards.find((card) => card.id === slot.entry)?.name ?? "Unavailable"}
              </span>
              <Button
                variant="ghost"
                aria-label={"Remove " + slot.at}
                onClick={() => change({ schedule: r.schedule.filter((item) => item.at !== slot.at) })}
              >
                <XIcon />
              </Button>
            </div>
          ))}
          <p className="text-xs text-fg-muted">
            Repeats each day in local time. The last wallpaper stays up until the next change.
          </p>
        </>
      )}
      {mode === "Daily" && <p>Rotate through your library at midnight each day.</p>}
      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-hairline pt-4">
        {p.mode !== "Fixed" && (
          <Button
            variant="ghost"
            onClick={() => {
              p.choose(p.active)
              p.setMode("Fixed")
            }}
          >
            Stop rotation
          </Button>
        )}
        <Button
          variant="primary"
          disabled={!valid}
          onClick={() => {
            change({ start: Date.now(), playlist })
            p.setMode(mode)
          }}
        >
          Start {mode.toLowerCase()}
          {mode === "Daily" || mode === "Adaptive" ? " rotation" : ""}
        </Button>
      </div>
    </div>
  )
}
