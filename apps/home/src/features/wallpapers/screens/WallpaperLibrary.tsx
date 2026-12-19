/**
 * Browse the Home catalog and inspect a selection without changing the desktop.
 * @stability unstable
 * @since 0.0.1
 */
import { usePreference } from "@envoyos/react/Access"
import { Button } from "@envoyos/ui/button"
import { CheckIcon, ClockIcon, FolderIcon, LayersIcon, SearchIcon, StarIcon, UploadIcon } from "@envoyos/ui/icons"
import { Effect, Schema } from "effect"
import { lazy, useRef, useState } from "react"

import { Details } from "../components/Details.tsx"
import { Thumbnail } from "../components/Media.tsx"
import { Rotation } from "../components/Rotation.tsx"
import { type Card, catalog, type Preferences } from "../model/catalog.ts"

import { archive } from "../model/packages.ts"
import type { Artwork } from "../model/storage.ts"

const Editor = lazy(() => import("../scenes/SceneEditor.tsx").then((module) => ({ default: module.SceneEditor })))

const decode = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Record(Schema.String, Schema.String)))
const sections = ["All", "Built-in", "My wallpapers", "Favorites", "Recently used", "Collections"]

/** @internal */
export default function WallpaperLibrary({ prefs: p }: { prefs: Preferences }) {
  const { library } = p
  const [editing, edit] = useState<Artwork | "new">()
  const [section, view] = useState("All")
  const [query, search] = useState("")
  const [group, filter] = useState("")
  const [favorites, favorite] = usePreference("home.wallpaperFavorites", "", "list")
  const [recent, remember] = usePreference("home.wallpaperRecent", "", "list")
  const [raw, save] = usePreference("home.wallpaperCollections", "{}", "json")
  const uploads = useRef<HTMLInputElement>(null)
  const inspector = useRef<HTMLDivElement>(null)
  const starred = favorites.split(",").filter(Boolean)
  const history = recent.split(",")
  const groups = decode(raw)
  const collections = groups._tag === "Some" ? groups.value : {}
  const cards = catalog(p)
  const selected = cards.find((card) => card.id === (library.selected || p.active)) ?? cards[0]!
  const names = [...new Set(Object.values(collections).filter(Boolean))]
  const visible = cards.filter((card) => {
    if (
      ![card.name, card.type, card.custom?.manifest.author].join(" ").toLowerCase().includes(query.trim().toLowerCase())
    ) return false

    if (section === "Built-in") return !!card.original?.id
    if (section === "Favorites") return starred.includes(card.id)
    if (section === "Recently used") return history.includes(card.id)
    if (section === "My wallpapers") return !card.original?.id
    if (section === "Collections") return group ? collections[card.id] === group : !!collections[card.id]

    return true
  })

  if (section === "Recently used") visible.sort((a, b) => history.indexOf(a.id) - history.indexOf(b.id))

  function choose(card: Card) {
    library.select(card.id)
    inspector.current?.scrollIntoView({ block: "nearest" })
  }

  function apply() {
    p.choose(selected.id)
    p.setMode("Fixed")
    remember([selected.id, ...history.filter((id) => id && id !== selected.id)].slice(0, 16).join(","))
  }

  const error = library.error && (
    <div role="alert" className="flex items-center gap-2 border-b border-hairline p-3 text-xs text-danger">
      <span className="flex-1">{library.error}</span>
      <Button variant="ghost" onClick={library.retry}>Retry</Button>
      <Button variant="ghost" onClick={() => library.report("")}>Dismiss</Button>
    </div>
  )

  if (editing) {
    const existing = editing === "new" ? undefined : editing
    const initial = existing?.scene
      ? { initial: { name: existing.manifest.name, files: existing.files, scene: existing.scene } }
      : {}

    return (
      <div className="flex h-full flex-col">
        {error}
        <div className="min-h-0 flex-1">
          <Editor
            {...initial}
            busy={library.busy}
            cancel={() => edit(undefined)}
            save={(name, scene, assets, poster) => {
              const id = existing && !existing.remote ? existing.id : "wall-" + crypto.randomUUID()
              const path = "poster-" + crypto.randomUUID() + (poster.type === "image/png" ? ".png" : ".webp")
              const files = new Map(assets)
              files.set(path, poster)
              files.set("scene.json", new Blob([JSON.stringify(scene)], { type: "application/json" }))

              const item: Artwork = {
                id,
                files,
                scene,
                manifest: {
                  schemaVersion: 1,
                  id,
                  name,
                  author: "You",
                  version: "1.0.0",
                  type: "scene",
                  entry: "scene.json",
                  poster: path,
                  preview: path
                }
              }

              library.run(Effect.gen(function*() {
                yield* archive(item)
                yield* library.store(item)

                edit(undefined)
                view("All")
                search("")
              }))
            }}
          />
        </div>
      </div>
    )
  }

  return (
    <div className="@container flex h-full flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-hairline px-4 py-3">
        <label className="flex h-8 min-w-28 flex-1 items-center gap-2 rounded-lg bg-field px-2.5 text-fg-muted focus-within:ring-2 focus-within:ring-accent-solid @2xl:max-w-60">
          <SearchIcon size={15} />
          <input
            type="search"
            className="min-w-0 flex-1 text-xs text-fg outline-none"
            placeholder="Search wallpapers"
            value={query}
            onChange={(event) => search(event.target.value)}
          />
        </label>
        <Button
          className="ml-auto"
          size="lg"
          variant={section === "Rotation" ? "secondary" : "ghost"}
          onClick={() => view(section === "Rotation" ? "All" : "Rotation")}
        >
          <ClockIcon />
          {section === "Rotation" ? "Library" : "Rotation"}
        </Button>
        <Button variant="secondary" size="lg" disabled={library.busy} onClick={() => edit("new")}>
          <LayersIcon />New scene
        </Button>
        <Button variant="primary" size="lg" disabled={library.busy} onClick={() => uploads.current?.click()}>
          <UploadIcon />
          {library.busy ? "Working…" : "Import"}
        </Button>
        <input
          ref={uploads}
          hidden
          type="file"
          multiple
          accept=".envoywall,.zip,.webp,.png,.jpg,.jpeg,.avif,.webm,.mp4"
          aria-label="Import wallpapers"
          onChange={(event) => {
            if (event.target.files?.length) {
              view("All")
              search("")
              library.importFiles(event.target.files)
            }
            event.target.value = ""
          }}
        />
      </div>
      {error}
      {section === "Rotation" ?
        (
          <div className="overflow-auto">
            <Rotation prefs={p} cards={cards} />
          </div>
        ) :
        (
          <div className="min-h-0 flex-1 overflow-auto @3xl:grid @3xl:grid-cols-[minmax(0,1fr)_minmax(292px,35%)]">
            <div className="min-w-0 p-4 @3xl:overflow-auto @4xl:p-5">
              <nav aria-label="Wallpaper filters" className="mb-5 flex flex-wrap gap-1">
                {sections.map((name) => (
                  <button
                    className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-fg-muted hover:text-fg aria-pressed:bg-field-2 aria-pressed:text-ink"
                    key={name}
                    aria-pressed={section === name}
                    onClick={() => view(name)}
                  >
                    {name}
                  </button>
                ))}
              </nav>
              {section === "Collections" && names.length > 0 && (
                <div className="mb-4 flex items-center gap-2 text-xs">
                  <FolderIcon />
                  <select
                    aria-label="Filter collection"
                    className="rounded-lg bg-field p-1"
                    value={group}
                    onChange={(event) => filter(event.target.value)}
                  >
                    <option value="">All collections</option>
                    {names.map((name) => <option key={name}>{name}</option>)}
                  </select>
                </div>
              )}
              <div className="grid grid-cols-2 gap-x-4 gap-y-5 @5xl:grid-cols-3">
                {visible.map((card) => (
                  <button
                    key={card.id}
                    aria-label={"Preview " + card.name}
                    aria-pressed={card.id === selected.id}
                    className="group min-w-0 text-left"
                    onClick={() => choose(card)}
                  >
                    <div className="relative aspect-[1.66] overflow-hidden rounded-xl bg-field shadow-hairline ring-accent-solid ring-offset-2 ring-offset-panel group-hover:brightness-110 group-aria-pressed:ring-2">
                      <Thumbnail card={card} />
                      {card.id === p.active && (
                        <span
                          aria-label="Current wallpaper"
                          className="absolute bottom-2 right-2 grid size-5 place-items-center rounded-full bg-accent-solid text-white shadow"
                        >
                          <CheckIcon size={13} />
                        </span>
                      )}
                      {starred.includes(card.id) && (
                        <StarIcon className="absolute right-2 top-2 fill-white text-white drop-shadow" size={14} />
                      )}
                    </div>
                    <div className="mt-2.5 truncate font-medium">{card.name}</div>
                    <div className="mt-0.5 truncate text-xs capitalize text-fg-muted">
                      {collections[card.id] || card.type}
                    </div>
                  </button>
                ))}
                {section === "All" && !query && (
                  <button
                    className="flex aspect-[1.66] w-full flex-col justify-center items-center gap-2 rounded-xl border border-dashed border-hairline p-2 text-center hover:bg-hover"
                    disabled={library.busy}
                    onClick={() => uploads.current?.click()}
                  >
                    <UploadIcon size={18} className="shrink-0 text-icon-muted" />
                    <div>
                      <div className="font-medium">Drop files or browse</div>
                      <div className="mt-1 hidden max-w-48 text-xs @3xl:block text-fg-muted">
                        Images, videos, ZIP and .envoywall files up to 64 MiB
                      </div>
                    </div>
                  </button>
                )}
              </div>
              {!visible.length && (
                <div className="my-8 text-center text-xs text-fg-muted">
                  {section === "Collections"
                    ? "Enter a collection name in wallpaper details."
                    : section === "Favorites"
                    ? "Star a wallpaper to keep it here."
                    : section === "Recently used"
                    ? "Wallpapers you apply appear here."
                    : "No matching wallpapers"}
                </div>
              )}
            </div>
            <div
              ref={inspector}
              className="border-hairline bg-field/35 p-4 @max-3xl:border-t @3xl:overflow-auto @3xl:border-l @4xl:p-5"
            >
              <Details
                key={selected.id}
                card={selected}
                prefs={p}
                apply={apply}
                edit={edit}
                favorite={starred.includes(selected.id)}
                toggle={() =>
                  favorite((starred.includes(selected.id)
                    ? starred.filter((id) => id !== selected.id)
                    : [...starred, selected.id]).join(","))}
                collection={collections[selected.id] ?? ""}
                collect={(value) => save(JSON.stringify({ ...collections, [selected.id]: value }))}
              />
            </div>
          </div>
        )}
    </div>
  )
}
