/**
 * Personal start page with keyboard access to the installed system hosts.
 * @stability unstable
 * @since 0.0.1
 */
import { AppIdentities } from "@envoyos/react-host/AppLabel"
import { useLaunch } from "@envoyos/react-host/Launch"
import { useOwnerIdentity } from "@envoyos/react-host/Owner"
import { useHomeScope } from "@envoyos/react-host/Preferences"
import { installation, origins } from "@envoyos/react/Branding"
import { launchMark, useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { BookOpen, Boxes, LayersIcon, LayoutGridIcon, MonitorIcon, UserRound } from "@envoyos/ui/icons"
import { useShortcut } from "@envoyos/ui/lib/shortcut"
import { Cause, Option, Predicate } from "effect"
import { AsyncResult } from "effect/reactivity"
import { lazy, Suspense, useEffect, useMemo, useState } from "react"

import { homeAtom, signedOut } from "../../../atoms/home.ts"
import { resumeHome } from "../../../lib/homeGrant.ts"
import { NotificationsMenu } from "../../notifications/components/NotificationsMenu.tsx"
import { Soundtrack, useTimeline } from "../../wallpapers/sound/Playback.tsx"
import { DesktopGrid } from "../../widgets/components/DesktopGrid.tsx"
import { WidgetDialogs } from "../../widgets/components/WidgetDialogs.tsx"
import { useBoard } from "../../widgets/hooks/useBoard.ts"
import { About } from "../components/About.tsx"
import { DesktopBar } from "../components/DesktopBar.tsx"
import { DesktopDock } from "../components/DesktopDock.tsx"
import { DesktopWindow } from "../components/DesktopWindow.tsx"
import { Shortcuts } from "../components/Shortcuts.tsx"
import { Wallpaper } from "../components/Wallpaper.tsx"
import { usePanels } from "../hooks/usePanels.ts"
import { usePersonalization } from "../hooks/usePersonalization.ts"
import { useDesktop } from "../model/desktop.ts"
import { installationWidgets } from "../model/widgets.ts"

const hosts = origins("home")

const Gallery = lazy(() => import("../../widgets/screens/Gallery.tsx"))

const WallpaperLibrary = lazy(() => import("../../wallpapers/screens/WallpaperLibrary.tsx"))

// Panels open after the desktop paints, so their code loads on first open.
const Personalization = lazy(() =>
  import("../components/Personalization.tsx").then((module) => ({ default: module.Personalization }))
)

const Library = lazy(() => import("../components/Library.tsx").then((module) => ({ default: module.Library })))

const Palette = lazy(() =>
  import("../../palette/components/Palette.tsx").then((module) => ({ default: module.Palette }))
)

const EditShortcut = lazy(() =>
  import("../components/Library.tsx").then((module) => ({ default: module.EditShortcut }))
)

/**
 * The owner's desktop. In preview it reads the same atoms over the preview connection and keeps its device state in
 * session storage.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function Home({ preview }: { readonly preview: boolean }) {
  const scope = useHomeScope()
  useEffect(() => {
    if (!preview && scope !== "local") launchMark("navigation")
    launchMark("useful")
    if (!preview) resumeHome(scope === "local")
  }, [preview, scope])
  const owner = useOwnerIdentity(preview || scope === "local", "home")
  const home = installation?.apps.home
  const kit = hosts.uikit + "/"
  const developer = installation?.developerTools ?? /(^|\.)localhost$/.test(location.hostname)
  const consoleUrl = hosts.console + "/"
  const suffix = preview ? "?preview" : ""
  const query = scope === "local" ? signedOut : homeAtom
  const dashboard = useAtomValue(query)
  const retry = useAtomRefresh(query)
  const summary = Option.getOrUndefined(AsyncResult.value(dashboard)) ?? null
  // A lost connection keeps the last summary on screen. Signed out, Home leaves for sign-in instead.
  const refused = scope !== "local" && dashboard._tag === "Failure" &&
    Predicate.isTagged(Option.getOrUndefined(Cause.findErrorOption(dashboard.cause)), "Unauthorized")
  const unreachable = scope !== "local" && dashboard._tag === "Failure" && !refused
  const relaunch = useLaunch()?.refresh

  // The summary refused the session before the bootstrap noticed: read the session again, which signs this tab out.
  useEffect(() => {
    if (refused) relaunch?.()
  }, [refused, relaunch])
  const identities = useMemo(
    () => new Map(summary?.apps.map((app) => [app.id, { ...app, slug: app.manifest ?? app.id }])),
    [summary]
  )
  const apps = useMemo(() => {
    const products = new Map(
      Object.values(scope === "local" ? {} : installation?.apps ?? {}).map((
        { id, name, origin }
      ) => [id, { id, name, origin }])
    )

    for (const app of summary?.apps ?? []) {
      products.set(app.id, {
        id: app.id,
        name: app.name,
        origin: app.origin ?? products.get(app.id)?.origin ?? "https://" + app.host
      })
    }
    for (const id of ["home", "auth", "console", "share", "ui"]) products.delete(id)

    return [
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
        href: hosts.account + suffix
      }
    ]
  }, [summary, scope, developer, kit, consoleUrl, suffix])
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

  const personal = usePersonalization(preview)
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
        slug: item?.slug ?? id,
        src: registered || customMark(item?.slug ?? id) || (id === "auth" ? owner?.image : undefined) || undefined
      }
    })
  )
  const folders = new Set(desktop.apps.filter((app) => app.folder).map((app) => app.id))
  const panels = usePanels(preview, folders)
  const { visible, close, editing } = panels
  const [calendar, setCalendar] = useState(false)
  const [notices, setNotices] = useState(false)
  // Unset until the owner first searches. The palette then stays mounted, so a run's toast outlives the dialog.
  const [palette, setPalette] = useState<boolean>()

  // Places outside the desktop. In preview the suffix keeps the next page in preview too.
  const places = {
    console: consoleUrl + suffix,
    // The owner is signed in here, so the link opens their sign-in details, not the sign-in form.
    account: hosts.account + (suffix ? suffix + "&passkeys" : "?passkeys"),
    inbox: consoleUrl + "inbox" + suffix,
    approvals: consoleUrl + "approvals" + suffix,
    activity: "/activity" + suffix
  }

  function show(id: string) {
    if (id === "search") return setPalette(true)
    if (id === "notifications") return setNotices(true)
    if (Object.hasOwn(places, id)) return location.assign(places[id as keyof typeof places])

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
      id: app.id,
      section: app.name,
      name: link.name,
      href: new URL(link.path, app.origin ?? "https://" + app.host).href
    }))
  )
  const items = installationWidgets(summary, unread, scope !== "local")
  const board = useBoard(items, preview, show, () => {
    if (!personal.widgets) personal.toggleWidgets()
  })
  const brand = owner?.name ?? installation?.name ?? "Workspace"
  useShortcut("Mod+Shift+U", () => show("gallery"))
  useShortcut("Mod+,", () => show("settings"))
  useShortcut("Mod+K", () => setPalette(true), { enabled: scope !== "local" })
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
            windows={windows}
            hideWindows={panels.hide}
            notifications={scope !== "local" && (
              <NotificationsMenu
                summary={summary}
                unreachable={unreachable}
                open={notices}
                onOpenChange={setNotices}
                links={places}
              />
            )}
            icons={personal.icons}
            widgets={personal.widgets}
            toggleIcons={personal.toggleIcons}
            toggleWidgets={personal.toggleWidgets}
            unreachable={unreachable ? { retry, retrying: dashboard.waiting } : undefined}
          />
          <DesktopDock
            apps={desktop.dock}
            show={show}
            active={panels.order}
            position={personal.position}
            autoHide={personal.auto === "on"}
            reorder={desktop.reorder}
          />
        </div>
        <div
          className={"absolute inset-x-0 top-9 bottom-20 flex px-4 pt-5 pb-3 md:px-6 md:pt-6 " +
            (unreachable ? "opacity-60 saturate-50 " : "") +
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
              />
            )}
          </DesktopGrid>
        </div>
        <WidgetDialogs board={board} />
        {palette !== undefined && (
          <Suspense fallback={null}>
            <Palette
              open={palette}
              onOpenChange={setPalette}
              destinations={[...apps, ...links]}
              activity={places.activity}
            />
          </Suspense>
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
              <Suspense fallback={<div className="p-5">Opening personalization…</div>}>
                <Personalization
                  board={board}
                  openLibrary={() => show("wallpapers")}
                  prefs={personal}
                  preview={preview}
                  signedIn={scope !== "local"}
                />
              </Suspense>
            )}
            {id === "wallpapers" && (
              <Suspense fallback={<div className="p-5">Opening library…</div>}>
                <WallpaperLibrary prefs={personal} />
              </Suspense>
            )}
            {(id === "launcher" || id === "folder") && (
              <Suspense fallback={<div className="p-5">Opening apps…</div>}>
                <Library
                  desktop={desktop}
                  preview={preview}
                  folder={id === "launcher" ? null : panels.folder}
                  openFolder={panels.openFolder}
                  edit={panels.editItem}
                  links={[...links, ...resources]}
                />
              </Suspense>
            )}
            {id === "shortcuts" && (
              <Suspense fallback={null}>
                <EditShortcut
                  key={editing.id}
                  desktop={desktop}
                  id={editing.id}
                  folder={editing.parent && folders.has(editing.parent) ? editing.parent : null}
                  done={() => close(id)}
                />
              </Suspense>
            )}
            {id === "about" && (
              <About brand={brand} description={home?.description} image={owner?.image} account={places.account} />
            )}
          </DesktopWindow>
        ))}
      </main>
    </AppIdentities>
  )
}
