/**
 * Search the available definitions and preview a new instance before adding it.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { Empty } from "@envoyos/ui/empty"
import { IconButton } from "@envoyos/ui/icon-button"
import {
  ChevronLeftIcon,
  LayersIcon,
  MonitorIcon,
  PlusIcon,
  SlidersHorizontalIcon,
  SparklesIcon,
  StarIcon
} from "@envoyos/ui/icons"
import { SearchField } from "@envoyos/ui/search-field"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { type ReactNode, type RefObject, useEffect, useRef, useState } from "react"

import { Choice } from "../../../components/Choice.tsx"
import { templates } from "../../home/model/templates.ts"
import { Builder } from "../builder/Builder.tsx"
import { TileSettings } from "../components/TileSettings.tsx"
import { SizePicker } from "../components/WidgetConfigure.tsx"
import { mat, WidgetPreview } from "../components/WidgetPreview.tsx"
import type { DesktopBoard } from "../hooks/useBoard.ts"
import type { Tile } from "../model/board.ts"
import { nativeTemplates } from "../native/catalog.tsx"
import { WebLibrary } from "../web/WebWidgets.tsx"

interface Entry {
  key: string
  name: string
  category: string
  description: string
  tile?: Tile
}

const primary = ["All widgets", "Favorites", "On desktop"]
const categories = [...primary, ...new Set(nativeTemplates.map((n) => n.category)), "Apps", "Web widgets"]
const symbols = [LayersIcon, StarIcon, MonitorIcon]

function catalog(board: DesktopBoard): Array<Entry> {
  return [
    ...nativeTemplates.map((n) => ({ ...n, key: "native/" + n.id })),
    ...board.items.map((item) => ({
      key: item.id,
      name: item.name,
      category: item.source === "app" ? "Apps" : "Workspace",
      description: item.source === "app" ? "From an installed app" : "From Home"
    })),
    ...Object.entries(templates).map(([key, t]) => ({
      key,
      name: t.name,
      category: "Personal",
      description: "Add your own content"
    })),
    ...board.library.items.map((w) => ({
      key: w.id,
      name: w.name,
      category: "Web widgets",
      description: "Installed on this device"
    }))
  ]
}

function Detail({ board, entry, back }: { board: DesktopBoard; entry: Entry; back: () => void }) {
  const [tile, set] = useState(() => board.defaults(entry.key))

  return (
    <div className="flex h-full flex-col gap-4 overflow-auto overscroll-contain p-5">
      <Button size="sm" variant="ghost" className="self-start" onClick={back}>
        <ChevronLeftIcon size={14} />Gallery
      </Button>
      <div className="grid min-h-fit items-center gap-6 @3xl:flex-1 @3xl:grid-cols-[1.2fr_1fr]">
        <div
          className={"grid min-h-56 place-items-center overflow-auto overscroll-contain rounded-2xl p-5 @3xl:h-full " +
            mat}
        >
          <WidgetPreview board={board} tile={tile} large />
        </div>
        <div className="grid min-w-0 gap-5 text-[13px]">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-ink">{entry.name}</h2>
            <p className="mt-1 text-fg-muted">{entry.description}</p>
          </div>
          <SettingsList aria-label="Widget settings">
            <SettingsRow title="Size">
              <SizePicker board={board} tile={tile} change={set} />
            </SettingsRow>
            <TileSettings board={board} tile={tile} configure={(settings) => set({ ...tile, settings })} />
          </SettingsList>
          <Button
            className="justify-self-start"
            onClick={() => {
              if (board.add(tile)) back()
            }}
          >
            <PlusIcon />Add widget
          </Button>
        </div>
      </div>
    </div>
  )
}

// Each live preview runs its widget. Mount it within 200 px of the visible list and unmount it when it scrolls away.
function NearView({ root, children }: { root: RefObject<HTMLElement | null>; children: ReactNode }) {
  const element = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(false)

  useEffect(() => {
    if (!element.current) return

    const observer = new IntersectionObserver(
      (entries) => setNear(entries.some((entry) => entry.isIntersecting)),
      { root: root.current, rootMargin: "200px" }
    )

    observer.observe(element.current)
    return () => observer.disconnect()
  }, [root])

  return <div ref={element} className="grid size-full place-items-center">{near && children}</div>
}

/** @internal */
export default function Gallery({ board }: { board: DesktopBoard }) {
  const list = useRef<HTMLElement>(null)
  const [category, choose] = useState(primary[0])
  const [search, query] = useState("")
  const [detail, open] = useState<Entry>()
  const favorites = board.state.favorites
  const desktop = category === "On desktop"
  const entries: Array<Entry> = desktop
    ? board.tiles.map((tile) => ({
      key: tile.id,
      name: board.title(tile),
      description: tile.size.replace("x", " × ") + " " + tile.finish,
      category,
      tile
    }))
    : catalog(board)
  const filtered = entries.filter((item) =>
    (category === "All widgets" || category === item.category ||
      category === "Favorites" && favorites.includes(item.key)) &&
    [item.name, item.description, item.category].join(" ").toLowerCase().includes(search.trim().toLowerCase())
  )

  function browse(value: string) {
    choose(value)
    query("")
    open(undefined)
  }

  if (board.builder) return <Builder key={board.builder} board={board} />
  if (detail) {
    return (
      <div className="@container h-full">
        <Detail board={board} entry={detail} back={() => open(undefined)} />
      </div>
    )
  }

  return (
    <div className="@container h-full text-[13px]">
      <div className="flex h-full flex-col @2xl:flex-row">
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-hairline p-3 max-@2xl:border-b @2xl:w-48 @2xl:flex-col @2xl:flex-nowrap @2xl:items-stretch @2xl:border-r ">
          <SearchField
            className="min-w-28 max-@2xl:flex-1"
            placeholder="Search widgets"
            aria-label="Search widgets"
            value={search}
            onChange={(e) => query(e.target.value)}
          />
          <div className="@2xl:hidden">
            <Choice
              label="Widget category"
              options={categories.map((value) => ({ value, label: value }))}
              value={category}
              onValueChange={browse}
            />
          </div>
          <nav
            aria-label="Widget categories"
            className="hidden min-h-0 flex-1 flex-col gap-0.5 overflow-auto overscroll-contain @2xl:flex"
          >
            {categories.map((item, i) => {
              const Icon = symbols[i] ?? nativeTemplates.find((t) => t.category === item)?.icon ?? LayersIcon
              return (
                <Button
                  key={item}
                  variant="unstyled"
                  size="custom"
                  aria-pressed={category === item}
                  className={"flex min-h-8 shrink-0 items-center justify-start gap-2 rounded-lg px-2.5 text-[13px] transition-colors hover:bg-hover active:bg-pressed " +
                    (item === category ? "bg-pressed font-medium text-ink" : "") +
                    (i === 3 ? " mt-3" : "")}
                  onClick={() => browse(item)}
                >
                  <Icon size={16} className="shrink-0 text-icon" />
                  {item}
                </Button>
              )
            })}
          </nav>
          <Button size="sm" variant="secondary" onClick={() => board.build("new")}>
            <SparklesIcon size={14} />Create widget
          </Button>
        </div>
        <section
          ref={list}
          key={category}
          className="min-h-0 min-w-0 flex-1 overflow-auto overscroll-contain p-4 @2xl:p-5"
        >
          {category === "Web widgets" ?
            <WebLibrary library={board.library} add={(id) => board.add(board.defaults(id))} /> :
            (
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold tracking-tight text-ink">
                  {category}
                  <span className="ms-2 text-xs font-normal text-fg-muted">{filtered.length}</span>
                </h2>
                <Button size="sm" variant="ghost" onClick={() => board.show("arrange")}>
                  <SlidersHorizontalIcon size={14} />Edit layout
                </Button>
              </div>
            )}
          <div className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(min(100%,212px),1fr))] gap-x-4 gap-y-5">
            {filtered.map(({ key, name, description, tile }, i) => {
              const entry = filtered[i]
              const personal = Object.entries(templates).find(([id]) => id === key)?.[1]
              const starred = favorites.includes(key)
              const inspect = () => tile ? board.select(tile.id) : personal ? board.edit(key) : open(entry)

              return (
                <article key={key} className="min-w-0 [content-visibility:auto] [contain-intrinsic-size:auto_238px]">
                  <div
                    className={"group/preview relative grid h-48 w-full place-items-center overflow-hidden rounded-2xl transition-shadow duration-150 hover:ring-2 hover:ring-accent-solid/40 has-focus-visible:ring-2 has-focus-visible:ring-accent-solid " +
                      mat}
                  >
                    {personal
                      ? <personal.icon className={personal.color} size={44} />
                      : (
                        <NearView root={list}>
                          <WidgetPreview tile={tile ?? board.defaults(key, key)} board={board} />
                        </NearView>
                      )}
                    <Button
                      size="custom"
                      variant="unstyled"
                      className="absolute! inset-0 size-full rounded-2xl active:bg-black/5"
                      aria-label={(tile ? "Configure desktop " : "Preview ") + name}
                      onClick={inspect}
                    />
                  </div>
                  <div className="mt-2 flex items-start gap-1 px-1">
                    <div className="me-auto min-w-0">
                      <h3 className="truncate font-medium text-ink">{name}</h3>
                      <p className="line-clamp-2 text-xs text-fg-muted" title={description}>{description}</p>
                    </div>
                    {!tile && (
                      <IconButton
                        className="shrink-0 rounded-full transition-colors hover:text-amber-500 active:bg-amber-400/20 aria-pressed:bg-amber-400/10"
                        aria-label={"Favorite " + name}
                        aria-pressed={starred}
                        onClick={() => board.favorite(key)}
                      >
                        <StarIcon className={starred ? "fill-amber-400 text-amber-500" : ""} size={16} />
                      </IconButton>
                    )}
                    <IconButton
                      variant="raised"
                      className="shrink-0 transition-colors hover:bg-accent-solid hover:text-white active:bg-accent-solid-hover"
                      aria-label={(tile ? "Edit " : "Add ") + name}
                      onClick={() => tile || personal ? inspect() : board.add(board.defaults(key))}
                    >
                      {tile ? <SlidersHorizontalIcon size={14} /> : <PlusIcon size={14} />}
                    </IconButton>
                  </div>
                </article>
              )
            })}
          </div>
          {!filtered.length && category !== "Web widgets" && (
            <Empty
              className="py-16"
              icon={category === "Favorites" ? <StarIcon /> : <LayersIcon />}
              title={search
                ? "No matching widgets"
                : category === "Favorites"
                ? "No favorites yet"
                : "No widgets here yet"}
              description={search
                ? "Try another word."
                : category === "Favorites"
                ? "Star a widget to keep it here."
                : desktop
                ? "Add one from All widgets."
                : undefined}
            />
          )}
        </section>
      </div>
    </div>
  )
}
