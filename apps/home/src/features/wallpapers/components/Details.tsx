/**
 * Live preview, per-wallpaper playback, device permissions and library actions.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { Disclosure } from "@envoyos/ui/collapsible"
import { CheckIcon, PauseIcon, PlayIcon, StarIcon, Trash2Icon } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { Slider } from "@envoyos/ui/slider"
import { Switch } from "@envoyos/ui/switch"
import { Toggle } from "@envoyos/ui/toggle"
import { Effect } from "effect"
import { useState } from "react"

import { Choice } from "../../../components/Choice.tsx"
import { Landscape } from "../../home/components/Wallpaper.tsx"
import { useMotion } from "../../home/hooks/useMotion.ts"
import { defaultScene } from "../../home/model/gallery.ts"
import { type Card, needsDownload, type Preferences } from "../model/catalog.ts"
import type { Artwork } from "../model/storage.ts"
import { SoundEditor } from "../sound/SoundEditor.tsx"
import { Properties } from "../web/Properties.tsx"
import { Player } from "./Media.tsx"
import { PackControls } from "./PackControls.tsx"
import { Sharing } from "./Sharing.tsx"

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
  const motion = useMotion(original ?? { id, name: card.name, thumbnail: "", layers: [] })
  const [confirm, ask] = useState(false)
  const [name, rename] = useState(card.name)
  const packId = original?.layers.length ? original.id : undefined
  const installed = packId ? p.packs.installed.get(packId) : undefined
  const missing = needsDownload(original)
  const locked = item?.manifest.type === "web" && !item.trusted
  const animated = !!original?.layers.length && !missing || item?.manifest.soundtrack?.length ||
    item && ["web", "video", "scene"].includes(item.manifest.type)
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
            key={original.id}
            scene={original}
            fit="Fit"
            fps={p.fps}
            lowPower={p.power === "Low"}
            paused={motion.paused}
            speed={motion.speed}
            muted={motion.disabled.join(",")}
          />
        )}
        {item && <Player item={item} prefs={p} paused={motion.paused} speed={motion.speed} />}
        {animated && !locked
          ? (
            <Button
              variant="unstyled"
              size="custom"
              className="absolute bottom-2.5 right-2.5 grid size-8 place-items-center rounded-full bg-black/50 pointer-coarse:size-11 text-white backdrop-blur-md hover:bg-black/70"
              aria-label={motion.paused ? "Play wallpaper" : "Pause wallpaper"}
              onClick={() => motion.change({ paused: !motion.paused })}
            >
              {motion.paused ? <PlayIcon /> : <PauseIcon />}
            </Button>
          )
          : null}
      </div>
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          {item && !item.remote
            ? (
              <Input
                aria-label="Wallpaper name"
                maxLength={96}
                value={name}
                onChange={(event) => rename(event.target.value)}
                onBlur={saveName}
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.currentTarget.blur()
                }}
                className="truncate text-lg font-semibold tracking-tight"
              />
            )
            : <h2 className="truncate text-lg font-semibold tracking-tight">{card.name}</h2>}
          <p className="mt-0.5 truncate text-xs text-fg-muted">
            {item
              ? item.manifest.author + "  v" + item.manifest.version
              : installed
              ? "EnvoyOS  v" + installed.version
              : original?.id
              ? "EnvoyOS"
              : "On this device"}
          </p>
        </div>
        <Button aria-label="Favorite" aria-pressed={favorite} variant="ghost" size="icon-lg" onClick={toggle}>
          <StarIcon className={favorite ? "fill-current text-amber-500" : ""} />
        </Button>
      </div>
      {packId && <PackControls id={packId} packs={p.packs} />}
      {missing ? null : item?.quarantined ?
        <p role="alert" className="text-xs">This wallpaper tried to leave its frame, so Home turned it off.</p> :
        locked ?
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
      {item?.scene && (
        <Button className="w-full" onClick={() => edit(item)}>{item.remote ? "Edit a copy" : "Edit scene"}</Button>
      )}
      {item?.trusted && <Properties item={item} library={p.library} />}
      {item && !canSync && (
        <p className="text-xs text-fg-muted">{item.remote ? "Synced copy" : "Stored on this device"}</p>
      )}
      <Disclosure label="More options">
        <SettingsList>
          {item && canSync && (
            <SettingsRow title="Sync across devices">
              <Switch
                aria-label="Sync across devices"
                disabled={busy}
                checked={!!item.remote}
                onCheckedChange={() => run(sync(item))}
              />
            </SettingsRow>
          )}
          <SettingsRow title="Collection">
            <Input
              aria-label="Collection"
              maxLength={40}
              placeholder="None"
              className="w-36"
              defaultValue={collection}
              onBlur={(event) => collect(event.target.value.trim())}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur()
              }}
            />
          </SettingsRow>
          {animated && !locked && (
            <SettingsRow title="Speed" hint={<span className="tabular-nums">{motion.speed / 100}×</span>}>
              <Slider
                className="w-36"
                thumbLabels={["Playback speed"]}
                min={25}
                max={200}
                step={25}
                value={motion.speed}
                onValueChange={(value) => motion.change({ speed: Number(value) })}
              />
            </SettingsRow>
          )}
          {animated && !locked && original && (
            <SettingsRow stacked title="Moving parts">
              <p className="hidden text-xs text-fg-muted motion-reduce:block">Motion paused by your device.</p>
              <div className="flex flex-wrap gap-1.5">
                {original.layers.map((layer) => (
                  <Toggle
                    key={layer}
                    variant="outline"
                    size="sm"
                    pressed={motion.layers.includes(layer)}
                    onPressedChange={(enabled) =>
                      motion.change({
                        disabled: enabled
                          ? motion.disabled.filter((value) => value !== layer)
                          : [...motion.disabled, layer]
                      })}
                  >
                    {layer}
                  </Toggle>
                ))}
              </div>
            </SettingsRow>
          )}
          {animated && (
            <SettingsRow title="Low power" hint={p.power === "Low" ? "Every animation is paused." : undefined}>
              <Switch
                aria-label="Low power"
                checked={p.power === "Low"}
                onCheckedChange={(low) => p.setPower(low ? "Low" : "Normal")}
              />
            </SettingsRow>
          )}
          {animated && p.power !== "Low" && (
            <SettingsRow title="Frame rate">
              <Choice
                label="Frame rate"
                value={String(p.fps)}
                onValueChange={p.setRate}
                className="w-28"
                options={["15", "30", "60"].map((value) => ({ value, label: value + " FPS" }))}
              />
            </SettingsRow>
          )}
        </SettingsList>
        {!missing && !locked && <SoundEditor card={card} prefs={p} />}
      </Disclosure>
      {!missing && (
        <div className="flex flex-wrap items-center gap-1 border-t border-hairline pt-3">
          <Sharing card={card} library={p.library} motion={motion} />
          {item && (
            <>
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
                          if (p.wall === id) p.choose(defaultScene.id)
                          if (favorite) toggle()
                          collect("")
                          p.changeRotation({
                            playlist: p.rotation.playlist.filter((value) => value !== id),
                            schedule: p.rotation.schedule.filter((slot) => slot.entry !== id),
                            dark: p.rotation.dark === id ? defaultScene.id : p.rotation.dark
                          })
                        })))
                      )}
                  >
                    Delete
                  </Button>{" "}
                  <Button variant="ghost" onClick={() => ask(false)}>Cancel</Button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </section>
  )
}
