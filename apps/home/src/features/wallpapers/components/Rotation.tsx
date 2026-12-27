/**
 * Choose which named wallpapers to show on a theme change, at a time or in a playlist.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { IconButton } from "@envoyos/ui/icon-button"
import { ClockIcon, XIcon } from "@envoyos/ui/icons"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { Switch } from "@envoyos/ui/switch"
import { TimePicker } from "@envoyos/ui/time-picker"
import { useState } from "react"

import { Choice } from "../../../components/Choice.tsx"
import { Choices } from "../../home/components/Choices.tsx"
import { type Card, needsDownload, type Preferences } from "../model/catalog.ts"
import { Thumbnail } from "./Media.tsx"

const intervals = [1, 5, 15, 30, 60, 180, 360, 1440].map((minutes) => ({
  value: String(minutes),
  label: minutes < 60 ? minutes + " min" : minutes / 60 + " h"
}))

// The zone the desktop clock shows. Schedules and daily changes follow it.
// Rotation follows the device's clock, as the desktop clock does.
const timeZoneName = Intl.DateTimeFormat().resolvedOptions().timeZone.replaceAll("_", " ")

/** @internal */
export function Rotation({ prefs: p, cards }: { prefs: Preferences; cards: ReadonlyArray<Card> }) {
  const { rotation: r, changeRotation: change } = p
  const [minutes, setMinutes] = useState(8 * 60)
  const time = String(Math.floor(minutes / 60)).padStart(2, "0") + ":" + String(minutes % 60).padStart(2, "0")
  const choices = cards.filter((card) =>
    !needsDownload(card.original) && (card.custom?.manifest.type !== "web" || card.custom.trusted)
  )
  const [entry, setEntry] = useState(choices[0]!.id)
  const options = choices.map((card) => ({ value: card.id, label: card.name }))
  const [mode, setMode] = useState(["Playlist", "Schedule", "Adaptive", "Daily"].includes(p.mode) ? p.mode : "Playlist")
  const playlist = r.playlist.filter((id) => choices.some((card) => card.id === id))
  const valid = mode === "Playlist" ?
    playlist.length > 0 :
    mode === "Schedule"
    ? r.schedule.some((slot) => choices.some((card) => card.id === slot.entry))
    : true

  return (
    <div className="mx-auto grid max-w-3xl gap-4 p-4 @3xl:p-5">
      <Choices
        name="Change wallpaper by"
        value={mode}
        options={["Playlist", "Schedule", "Adaptive", "Daily"].map((option) => ({ value: option, label: option }))}
        change={setMode}
      />
      {mode === "Playlist" && (
        <>
          <SettingsList>
            <SettingsRow title="Change every">
              <Choice
                label="Change every"
                className="w-28"
                value={String(r.interval)}
                options={intervals}
                onValueChange={(interval) => change({ interval: Number(interval) })}
              />
            </SettingsRow>
            <SettingsRow title="Shuffle">
              <Switch aria-label="Shuffle" checked={r.random} onCheckedChange={(random) => change({ random })} />
            </SettingsRow>
          </SettingsList>
          <p className="px-1 text-fg-muted">Pick wallpapers in the order they should play.</p>
          <div className="grid grid-cols-2 gap-3 @md:grid-cols-3 @4xl:grid-cols-4">
            {choices.map((card) => {
              const position = playlist.indexOf(card.id)

              return (
                <Button
                  variant="unstyled"
                  size="custom"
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
                </Button>
              )
            })}
          </div>
        </>
      )}
      {mode === "Adaptive" && (
        <SettingsList description="Follows the light or dark theme." title="Adaptive">
          {["Light", "Dark"].map((label) => (
            <SettingsRow key={label} title={label}>
              <Choice
                label={label}
                className="w-52"
                value={label === "Dark" ? r.dark : p.wall}
                options={options}
                onValueChange={(next) => label === "Dark" ? change({ dark: next }) : p.choose(next)}
              />
            </SettingsRow>
          ))}
        </SettingsList>
      )}
      {mode === "Schedule" && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <TimePicker
              aria-label="Local time"
              className="w-52 @max-md:w-full"
              value={minutes}
              step={1}
              onValueChange={setMinutes}
            />
            <Choice
              label="Scheduled wallpaper"
              value={entry}
              onValueChange={setEntry}
              options={options}
              className="min-w-36 flex-1"
            />
            <Button
              size="lg"
              variant="secondary"
              className="ms-auto pointer-coarse:h-11"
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
          {r.schedule.length > 0 && (
            <SettingsList>
              {r.schedule.map((slot) => (
                <SettingsRow
                  key={slot.at}
                  icon={<ClockIcon />}
                  title={<span className="tabular-nums">{slot.at}</span>}
                  hint={choices.find((card) => card.id === slot.entry)?.name ?? "Unavailable"}
                >
                  <IconButton
                    aria-label={"Remove " + slot.at}
                    onClick={() => change({ schedule: r.schedule.filter((item) => item.at !== slot.at) })}
                  >
                    <XIcon size={16} />
                  </IconButton>
                </SettingsRow>
              ))}
            </SettingsList>
          )}
          <p className="px-1 text-xs text-fg-muted">
            Repeats each day in {timeZoneName}. Each wallpaper stays until the next time.
          </p>
        </>
      )}
      {mode === "Daily" && (
        <p className="px-1 text-fg-muted">A new wallpaper every day at midnight in {timeZoneName}.</p>
      )}
      <div className="flex flex-wrap items-center justify-end gap-2">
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
