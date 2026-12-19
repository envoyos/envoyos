/**
 * Personal start page with keyboard access to the installed system hosts.
 * @stability unstable
 * @since 0.0.1
 */
import { AppIdentities } from "@envoyos/react-host/AppLabel"
import { IdentityMark } from "@envoyos/react-host/IdentityMark"
import { useOwner } from "@envoyos/react-host/Owner"
import { useHomeScope } from "@envoyos/react-host/Preferences"
import { installation, origins } from "@envoyos/react/Branding"
import { launchMark, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { BookOpen, Boxes, LayersIcon, LayoutGridIcon, MonitorIcon, UserRound } from "@envoyos/ui/icons"
import { useHotkey } from "@tanstack/react-hotkeys"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { lazy, Suspense, useEffect, useState } from "react"

import { homeAtom, signedOut } from "../../../atoms/home.ts"
import { resumeHome } from "../../../lib/homeGrant.ts"
import { example } from "../../../preview/home.ts"
import { Soundtrack, useTimeline } from "../../wallpapers/sound/Playback.tsx"
import { DesktopGrid } from "../../widgets/components/DesktopGrid.tsx"
import { WidgetDialogs } from "../../widgets/components/WidgetDialogs.tsx"
import { useBoard } from "../../widgets/hooks/useBoard.ts"
import Personal from "../components/Activity.tsx"
import { DesktopBar } from "../components/DesktopBar.tsx"
import { DesktopDock } from "../components/DesktopDock.tsx"
import { DesktopWindow } from "../components/DesktopWindow.tsx"
import { EditShortcut, Library } from "../components/Library.tsx"
import { Personalization, usePersonalization } from "../components/Personalization.tsx"
import { Shortcuts } from "../components/Shortcuts.tsx"
import { Wallpaper } from "../components/Wallpaper.tsx"
import { usePanels } from "../hooks/usePanels.ts"
import { useDesktop } from "../model/desktop.ts"
import { installationWidgets } from "../model/widgets.ts"

const hosts = origins("home")

const Gallery = lazy(() => import("../../widgets/screens/Gallery.tsx"))

const WallpaperLibrary = lazy(() => import("../../wallpapers/screens/WallpaperLibrary.tsx"))

/**
 * The preview routes to local examples without requesting an operator session.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function Home({ scenario }: { readonly scenario: string | null }) {
  const [open, setOpen] = useState(scenario === "launcher")
  const preview = scenario !== null
  const scope = useHomeScope()
  useEffect(() => {
    if (!preview && scope !== "local") launchMark("navigation")
    launchMark("useful")
    if (!preview) resumeHome(scope === "local")
  }, [preview, scope])
  const owner = useOwner(preview || scope === "local", "home")
  const local = location.hostname === "localhost"
  const home = installation?.apps.home
  const kit = local ? "http://localhost:4000/" : hosts.console.replace("https://console.", "https://ui.") + "/"
  const developer = installation?.developerTools ?? (local || location.hostname.endsWith(".localhost"))
  const consoleUrl = local ? "http://localhost:4004/" : hosts.console + "/"
  const suffix = preview ? "?preview" : ""
  const query = scenario ? example(scenario) : scope === "local" ? signedOut : homeAtom
  const dashboard = useAtomValue(query)
  const summary = Option.getOrUndefined(AsyncResult.value(dashboard)) ?? null
  const identities = new Map(summary?.apps.map((app) => [app.id, app]))
  const products = new Map(
    Object.values(scope === "local" ? {} : installation?.apps ?? {}).map((
      { id, name, origin }
    ) => [id, { id, name, origin }])
  )
  if (summary) {
    for (const app of summary.apps) {
      products.set(app.id, {
        id: app.id,
        name: app.name,
        origin: app.origin ?? products.get(app.id)?.origin ?? "https://" + app.host
      })
    }
  }
  for (const id of ["home", "auth", "console", "share", "ui"]) products.delete(id)
  const apps = [
    ...developer ? [{ id: "ui", name: "UI kit", icon: Boxes, href: kit }] : [],
    ...[...products.values()].map(({ id, name, origin }) => ({ id, name, href: origin, icon: undefined })),
    {
      id: "console",
      name: installation?.apps.console?.name ?? "Console",
      icon: MonitorIcon,
      href: consoleUrl + suffix
    },
    {
      id: "auth",
      name: installation?.apps.auth?.name ?? "Account",
      icon: UserRound,
      href: (local ? "/auth" : hosts.account) + suffix
    }
  ]
  const customMark = (id: string) => installation?.apps[id]?.icon || installation?.apps[id]?.logo
  const resources = [
    ...developer ?
      [
        { name: "Icons", icon: LayoutGridIcon, href: kit + "foundations/icons" },
        { name: "Illustrations", icon: LayersIcon, href: kit + "foundations/illustrations" }
      ] :
      [],
    ...installation?.docs ? [{ name: "Documentation", icon: BookOpen, href: installation.docs }] : [],
    ...installation?.support ? [{ name: "Support", icon: UserRound, href: installation.support }] : []
  ]

  const personal = usePersonalization(preview, scenario)
  const desktop = useDesktop(
    preview,
    apps.map(({ id, name, href }) => {
      const item = identities.get(id)
      const registered = item?.origin && item.icon && /^\/[a-zA-Z0-9_-]+\.(?:png|svg|webp)$/.test(item.icon)
        ? new URL(item.icon, item.origin).href
        : undefined
      return {
        id,
        name,
        href,
        src: registered || customMark(id) || (id === "auth" ? owner?.image : undefined) || undefined
      }
    })
  )
  const folders = new Set(desktop.apps.filter((app) => app.folder).map((app) => app.id))
  const panels = usePanels(scenario, folders)
  const { visible, close, editing } = panels
  const [calendar, setCalendar] = useState(false)

  function show(id: string) {
    if (id === "calendar") {
      if (window.matchMedia("(max-width: 639px)").matches) panels.hide()
      setCalendar(true)
      return
    }

    if (id === "arrange") {
      panels.hide()
      board.enable()
      board.setEditing(true)
      return
    }

    if (id === "gallery") board.setEditing(false)
    panels.show(id)
  }

  const unread = summary?.inbox.filter((n) => n.status.toLowerCase() === "unread").length ?? 0
  const links = [...identities.values()].flatMap((app) =>
    [...app.desktop?.shortcuts ?? [], ...app.desktop?.commands ?? []].map((link) => ({
      section: app.name,
      name: link.name,
      href: new URL(link.path, app.origin ?? "https://" + app.host).href
    }))
  )
  const items = installationWidgets(summary, unread)
  const board = useBoard(items, preview, show, () => {
    if (!personal.widgets) personal.toggleWidgets()
  })
  const brand = owner?.name ?? installation?.name ?? "Workspace"
  const search = () => setOpen(true)
  useHotkey("Mod+Shift+U", () => show("gallery"))
  useHotkey("Mod+K", search)
  useHotkey("Mod+,", () => show("settings"))
  const front = visible.at(-1)?.id
  const windows = panels.windows.map((w) => ({
    ...w,
    title: w.id === "folder"
      ? desktop.apps.find((app) => app.id === panels.folder)?.name ?? w.title
      : w.id === "shortcuts"
      ? editing.id === "new:folder" ? "New folder" : editing.id === "new:link" ? "New shortcut" : "Rename"
      : w.title
  }))
  const covered = visible.some((panel) => panel.id === "wallpapers")
  const timeline = useTimeline(personal, covered)

  return (
    <AppIdentities value={identities}>
      <main
        data-desktop=""
        onDragOver={(event) => {
          if (event.dataTransfer.types.includes("Files")) event.preventDefault()
        }}
        onDrop={(event) => {
          if (!event.dataTransfer.files.length || event.defaultPrevented) return

          event.preventDefault()
          show("wallpapers")
          personal.library.importFiles(event.dataTransfer.files)
        }}
        className="relative isolate h-dvh overflow-clip bg-[#172138] text-[13px] text-fg [&_a]:focus-ring [&_button]:focus-ring"
      >
        <h1 className="sr-only">{home?.title ?? home?.name ?? "Home"}</h1>
        <Wallpaper prefs={personal} covered={covered} onTimeline={timeline.sync} />
        <Soundtrack prefs={personal} timeline={timeline} />
        <div className={front ? "max-sm:hidden" : ""}>
          <DesktopBar
            calendar={calendar}
            setCalendar={setCalendar}
            brand={brand}
            image={owner?.image}
            show={show}
            search={search}
            windows={windows}
            unread={unread}
            hide={panels.hide}
            icons={personal.icons}
            widgets={personal.widgets}
            toggleIcons={personal.toggleIcons}
            toggleWidgets={personal.toggleWidgets}
          />
          <DesktopDock
            apps={desktop.dock}
            show={show}
            search={search}
            active={panels.order}
            position={personal.position}
            autoHide={personal.auto === "on"}
            reorder={desktop.reorder}
          />
        </div>
        <div
          className={"absolute inset-x-0 top-9 bottom-20 flex px-4 pt-5 pb-3 md:px-6 md:pt-6 " +
            (personal.position === "left"
              ? "sm:left-20 sm:bottom-4"
              : personal.position === "right"
              ? "sm:right-20 sm:bottom-4"
              : "")}
        >
          <DesktopGrid
            board={board}
            visible={personal.widgets}
            thumbnail={personal.scene.thumbnail}
            power={personal.power === "Low"}
            covered={covered || !!front && window.matchMedia("(max-width: 639px)").matches}
          >
            {(reserved) => (
              <Shortcuts
                reserved={reserved}
                desktop={desktop}
                size={personal.size === "Small" ? 40 : personal.size === "Large" ? 64 : 52}
                visible={personal.icons}
                show={show}
                edit={panels.editItem}
                folder={panels.openFolder}
                search={search}
              />
            )}
          </DesktopGrid>
        </div>
        <WidgetDialogs board={board} />
        {query !== signedOut && dashboard._tag === "Failure" && !panels.order.includes("activity") && (
          <Button
            variant="unstyled"
            size="custom"
            className="absolute bottom-24 left-1/2 -translate-x-1/2 rounded-full bg-panel px-4 py-2 shadow-menu"
            onClick={() => show("activity")}
          >
            {summary ? "View previous activity" : "Activity unavailable. View details"}
          </Button>
        )}
        {windows.filter((w) => visible.some((v) => v.id === w.id)).map(({ id, title }) => (
          <DesktopWindow
            key={id}
            id={id}
            title={title}
            active={front === id}
            preview={preview}
            position={personal.position}
            onFocus={() => show(id)}
            onClose={() => {
              if (id === "gallery") board.build("")
              close(id)
            }}
            onMinimize={() => panels.minimize(id)}
          >
            {id === "gallery" && (
              <Suspense fallback={<div className="p-5">Opening widgets…</div>}>
                <Gallery key={scope} board={board} />
              </Suspense>
            )}
            {id === "settings" && (
              <Personalization
                board={board}
                openLibrary={() => show("wallpapers")}
                prefs={personal}
                preview={preview}
              />
            )}
            {id === "wallpapers" && (
              <Suspense fallback={<div className="p-5">Opening library…</div>}>
                <WallpaperLibrary prefs={personal} />
              </Suspense>
            )}
            {(id === "launcher" || id === "folder") && (
              <Library
                desktop={desktop}
                preview={preview}
                folder={id === "launcher" ? null : panels.folder}
                openFolder={panels.openFolder}
                edit={panels.editItem}
                links={[...links, ...resources]}
              />
            )}
            {id === "shortcuts" && (
              <EditShortcut
                key={editing.id}
                desktop={desktop}
                id={editing.id}
                folder={editing.parent && folders.has(editing.parent) ? editing.parent : null}
                done={() => close(id)}
              />
            )}
            {id === "about" && (
              <section className="grid justify-items-center gap-3 p-7 text-center">
                <IdentityMark app="home" size={56} fallback={owner?.image} />
                <h2 className="text-lg font-semibold">{brand}</h2>
                <p className="text-fg-muted">{home?.description ?? "Your personal workspace"}</p>
                <a href={apps.at(-1)?.href} className="text-accent">Manage account ↗</a>
                <dl className="mt-3 grid w-full gap-3 text-xs">
                  {[
                    ["Search", "⌘ / Ctrl K"],
                    ["Personalization", "⌘ / Ctrl ,"],
                    ["Move selected icon", "Alt + arrow keys"],
                    ["Rename", "F2"],
                    ["Close window", "Esc"]
                  ].map(([label, key]) => (
                    <div key={key} className="flex justify-between">
                      <dt>{label}</dt>
                      <dd className="text-fg-muted">{key}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}
            {id === "activity" && (
              <div className="p-5">
                <Personal query={query} preview={preview} consoleUrl={consoleUrl} />
              </div>
            )}
          </DesktopWindow>
        ))}
        {open && (
          <Personal
            query={query}
            preview={preview}
            consoleUrl={consoleUrl}
            close={() => setOpen(false)}
            entries={[
              ...apps.map(({ id, name, href, icon }) => ({
                name: desktop.layout.names[id] || name,
                href,
                icon,
                app: icon && !customMark(id) ? undefined : id
              })),
              ...desktop.apps.filter((a) => a.id.startsWith("user:") && !a.folder),
              ...links,
              ...resources
            ]}
            show={show}
          />
        )}
      </main>
    </AppIdentities>
  )
}
