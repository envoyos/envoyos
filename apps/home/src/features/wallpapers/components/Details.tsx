/**
 * Live preview, per-wallpaper playback, device permissions and library actions.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { CheckIcon, CopyIcon, DownloadIcon, PauseIcon, PlayIcon, StarIcon, Trash2Icon } from "@envoyos/ui/icons"
import { Slider } from "@envoyos/ui/slider"
import { Switch } from "@envoyos/ui/switch"
import { Effect } from "effect"
import { useState } from "react"

import { Landscape } from "../../home/components/Wallpaper.tsx"
import { useMotion } from "../../home/components/WallpaperPicker.tsx"
import type { Card, Preferences } from "../model/catalog.ts"
import { archive } from "../model/packages.ts"
import type { Artwork } from "../model/storage.ts"
import { Properties } from "../web/Properties.tsx"
import { Player } from "./Media.tsx"

const row = "flex items-center justify-between gap-3 text-xs"

/** @internal */
export function Details({ card, prefs: p, apply, edit, favorite, toggle, collection, collect }: {
  card: Card
  prefs: Preferences
  apply: () => void
  edit: (item: Artwork) => void
  favorite: boolean
  toggle: () => void
  collection: string
  collect: (value: string) => void
}) {
  const { custom: item, original, id } = card
  const { run, store, sync, canSync, busy, remove } = p.library
  const motion = useMotion(original ?? { name: id, thumbnail: "", layers: [] })
  const [confirm, ask] = useState(false)
  const [name, rename] = useState(card.name)
  const locked = item?.manifest.type === "web" && !item.trusted
  const animated = original?.layers.length || item && ["web", "video", "scene"].includes(item.manifest.type)
  const applied = p.active === id && p.mode === "Fixed"

  function saveName() {
    if (item && name.trim() && name.trim() !== item.manifest.name) {
      run(store({ ...item, manifest: { ...item.manifest, name: name.trim() } }))
    } else rename(card.name)
  }

  return (
    <section aria-label="Wallpaper details" className="space-y-4">
      <div className="relative aspect-video overflow-hidden rounded-xl bg-[#172138] shadow-hairline">
        {original && (
          <Landscape
            scene={original}
            fit="Fit"
            paused={motion.paused || p.power === "Low"}
            speed={motion.speed}
            muted={motion.disabled.join(",")}
          />
        )}
        {item && <Player item={item} prefs={p} paused={motion.paused} speed={motion.speed} />}
        {animated && !locked
          ? (
            <button
              className="absolute bottom-2.5 right-2.5 grid size-8 place-items-center rounded-full bg-black/50 text-white backdrop-blur-md hover:bg-black/70"
              aria-label={motion.paused ? "Play wallpaper" : "Pause wallpaper"}
              onClick={() => motion.change({ paused: !motion.paused })}
            >
              {motion.paused ? <PlayIcon /> : <PauseIcon />}
            </button>
          )
          : null}
      </div>
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          {item && !item.remote
            ? (
              <input
                aria-label="Wallpaper name"
                maxLength={96}
                value={name}
                onChange={(event) => rename(event.target.value)}
                onBlur={saveName}
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.currentTarget.blur()
                }}
                className="w-full truncate rounded text-lg font-semibold tracking-tight hover:bg-field"
              />
            )
            : <h2 className="truncate text-lg font-semibold tracking-tight">{card.name}</h2>}
          <p className="mt-0.5 truncate text-xs text-fg-muted">
            {item
              ? item.manifest.author + "  v" + item.manifest.version
              : original?.id
              ? "EnvoyOS  v1.0.0"
              : "On this device"}
          </p>
        </div>
        <Button aria-label="Favorite" aria-pressed={favorite} variant="ghost" size="icon-lg" onClick={toggle}>
          <StarIcon className={favorite ? "fill-current text-amber-500" : ""} />
        </Button>
      </div>
      {locked ?
        (
          <div className="space-y-2 text-xs">
            <p>This package runs scripts in an isolated frame. Only enable creators you trust.</p>
            <Button variant="primary" disabled={busy} onClick={() => run(store({ ...item, trusted: true }))}>
              Enable on this device
            </Button>
          </div>
        ) :
        (
          <Button className="w-full" size="lg" variant={applied ? "secondary" : "primary"} onClick={apply}>
            {applied
              ? (
                <>
                  <CheckIcon />Applied
                </>
              )
              : "Set wallpaper"}
          </Button>
        )}
      {animated && !locked ?
        (
          <div className="space-y-3 border-t border-hairline pt-4">
            <div className={row}>
              <span className="font-medium">Playback speed</span>
              <span className="tabular-nums text-fg-muted">{motion.speed / 100}×</span>
            </div>
            <Slider
              thumbLabels={["Playback speed"]}
              min={25}
              max={200}
              step={25}
              value={motion.speed}
              onValueChange={(value) => motion.change({ speed: Number(value) })}
            />
            {original && (
              <div className="flex flex-wrap gap-1.5">
                {original.layers.map((layer) => (
                  <button
                    key={layer}
                    className="rounded-lg bg-field px-2 py-1 text-xs text-fg-muted aria-pressed:bg-accent-solid/10 aria-pressed:text-accent"
                    aria-pressed={motion.layers.includes(layer)}
                    onClick={() =>
                      motion.change({
                        disabled: motion.layers.includes(layer)
                          ? [...motion.disabled, layer]
                          : motion.disabled.filter((value) => value !== layer)
                      })}
                  >
                    {layer}
                  </button>
                ))}
              </div>
            )}
            <p className="hidden motion-reduce:block text-xs text-fg-muted">Motion paused by your device.</p>
          </div>
        ) :
        null}
      {item?.scene && (
        <Button className="w-full" onClick={() => edit(item)}>{item.remote ? "Edit a copy" : "Edit scene"}</Button>
      )}
      {item?.trusted && <Properties item={item} library={p.library} />}
      <div className="space-y-3 border-t border-hairline pt-4">
        <label className={row}>
          Collection<input
            maxLength={40}
            placeholder="Add to collection"
            className="h-7 w-36 rounded-lg bg-field px-2"
            defaultValue={collection}
            onBlur={(event) => collect(event.target.value.trim())}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur()
            }}
          />
        </label>
        {animated ?
          (
            <>
              <label className={row}>
                Low power mode<Switch
                  checked={p.power === "Low"}
                  onCheckedChange={(low) => p.setPower(low ? "Low" : "Normal")}
                />
              </label>
              {p.power === "Low"
                ? <p className="text-xs text-fg-muted">All animations are paused.</p>
                : (
                  <label className={row}>
                    Animation target<select
                      aria-label="Frame rate"
                      value={p.fps}
                      onChange={(event) => p.setRate(event.target.value)}
                      className="h-7 rounded-lg bg-field px-2"
                    >
                      {[15, 30, 60].map((rate) => <option key={rate} value={rate}>{rate} FPS</option>)}
                    </select>
                  </label>
                )}
            </>
          ) :
          null}
        {item && (canSync
          ? (
            <label className={row}>
              Sync across devices<Switch
                disabled={busy}
                checked={!!item.remote}
                onCheckedChange={() => run(sync(item))}
              />
            </label>
          )
          : <p className="text-xs text-fg-muted">{item.remote ? "Synced copy" : "Stored on this device"}</p>)}
      </div>
      {item && (
        <div className="flex flex-wrap items-center gap-1 border-t border-hairline pt-3">
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() =>
              run(
                archive(item).pipe(Effect.map((file) => {
                  const link = document.createElement("a")
                  link.href = URL.createObjectURL(file)
                  link.download = file.name
                  link.click()
                  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
                }))
              )}
          >
            <DownloadIcon />Export
          </Button>
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => {
              const copy = {
                ...item,
                id: "wall-" + crypto.randomUUID(),
                manifest: { ...item.manifest, name: card.name.slice(0, 90) + " copy" }
              }
              delete copy.remote
              run(store(copy))
            }}
          >
            <CopyIcon />Duplicate
          </Button>
          <Button
            variant="ghost"
            className="ml-auto text-danger"
            aria-label="Delete wallpaper"
            disabled={busy}
            onClick={() => ask(true)}
          >
            <Trash2Icon />
          </Button>
          {confirm && (
            <div className="w-full space-y-2 pt-2 text-xs">
              <p>
                {item.remote
                  ? "Delete this wallpaper from all synced devices?"
                  : "Delete this wallpaper from this device?"}
              </p>
              <Button
                variant="danger"
                disabled={busy}
                onClick={() =>
                  run(
                    remove(item).pipe(Effect.tap(() => Effect.sync(() => {
                      if (p.wall === id) p.choose("Alpine glow")
                      if (favorite) toggle()
                      collect("")
                      p.changeRotation({
                        playlist: p.rotation.playlist.filter((value) => value !== id),
                        schedule: p.rotation.schedule.filter((slot) => slot.entry !== id),
                        dark: p.rotation.dark === id ? "Far orbit" : p.rotation.dark
                      })
                    })))
                  )}
              >
                Delete
              </Button>{" "}
              <Button variant="ghost" onClick={() => ask(false)}>Cancel</Button>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
