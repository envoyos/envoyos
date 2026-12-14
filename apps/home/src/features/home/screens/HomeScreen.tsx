/**
 * Personal start page with keyboard access to the installed system hosts.
 * @stability unstable
 * @since 0.0.1
 */
import { Glass } from "@envoyos/glass-ui"
import { AppIdentities } from "@envoyos/react-host/AppLabel"
import { useOwner } from "@envoyos/react-host/Owner"
import { usePreference } from "@envoyos/react/Access"
import { installation, origins } from "@envoyos/react/Branding"
import { useAtomValue } from "@envoyos/react/Runtime"
import {
  ArrowUpRight,
  BookOpen,
  Boxes,
  LayersIcon,
  LayoutGridIcon,
  MonitorIcon,
  Search,
  StarIcon,
  UserRound
} from "@envoyos/ui/icons"
import { Switch } from "@envoyos/ui/switch"
import { ThemeSwitch } from "@envoyos/ui/theme"
import { useHotkey } from "@tanstack/react-hotkeys"
import { type CSSProperties, lazy, Suspense, useState } from "react"

import { homeAtom } from "../../../atoms/home.ts"
import { example } from "../../../preview/home.ts"
import { IconPicker, readIcon, useAppearance } from "../components/Appearance.tsx"
import { DesktopIcon } from "../components/DesktopIcon.tsx"
import { DesktopMenu, type Panel } from "../components/DesktopMenu.tsx"
import { DesktopWindow } from "../components/DesktopWindow.tsx"
import { Dock } from "../components/Dock.tsx"
import { Calendar, DesktopClock } from "../components/Widgets.tsx"

const Personal = lazy(() => import("../components/Activity.tsx"))

const hosts = origins("home")

/**
 * The preview routes to local examples without requesting an operator session.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function Home({ scenario }: { readonly scenario: string | null }) {
  const [open, setOpen] = useState(scenario === "launcher")
  const preview = scenario !== null
  const owner = useOwner(preview, "home")
  const local = location.hostname === "localhost"
  const home = installation?.apps.home
  const kit = local ? "http://localhost:4000/" : "https://ui." + location.host + "/"
  const developer = installation?.developerTools ?? (local || location.hostname.endsWith(".localhost"))
  const consoleUrl = local ? "http://localhost:4004/" : hosts.console + "/"
  const suffix = preview ? "?preview" : ""
  const [favorite, setFavorite] = usePreference(
    preview ? "home.demo.v1.favorite" : "home.v1.favorite",
    installation?.defaultApp ?? "console"
  )

  const query = scenario ? example(scenario) : homeAtom
  const dashboard = useAtomValue(query)
  const identities = new Map(dashboard._tag === "Success" ? dashboard.value.apps.map((app) => [app.id, app]) : [])
  const products = new Map(
    Object.values(installation?.apps ?? {}).map(({ id, name, origin }) => [id, { id, name, origin }])
  )
  if (dashboard._tag === "Success") {
    for (const app of dashboard.value.apps) {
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

  const { wallpaper, style, size, magnify, settings } = useAppearance(preview)
  const [widgets, setWidgets] = usePreference(preview ? "home.demo.v1.widgets" : "home.v1.widgets", "on")
  const [launch, setLaunch] = usePreference(preview ? "home.demo.v1.launch" : "home.v1.launch", "tab")
  const [panel, setPanel] = useState<Panel | null>(
    scenario === "activity" || scenario === "empty" || scenario === "offline" || scenario === "loading"
      ? "Activity"
      : null
  )
  const [minimized, minimize] = useState(false)
  const [selected, select] = useState("")
  const [icons, changeIcons] = useState<Record<string, string>>({})
  const visible = minimized ? null : panel ?? (dashboard._tag === "Failure" ? "Activity" : null)
  const brand = installation?.customName ? installation.name : owner?.name ?? "Workspace"
  const shortcuts = apps.map((app) => {
    const item = identities.get(app.id)
    const registered = item?.origin && item.icon && /^\/[a-zA-Z0-9_-]+\.(?:png|svg|webp)$/.test(item.icon)
      ? new URL(item.icon, item.origin).href :
      customMark(app.id)
    const src = (icons[app.id] ?? readIcon(app.id, preview)) || registered ||
      (app.id === "auth" ? owner?.image ?? undefined : undefined)

    return { ...app, src }
  }).toSorted((a, b) => Number(b.id === favorite) - Number(a.id === favorite))
  const current = shortcuts.find((app) => app.id === selected) ?? shortcuts[0]

  function show(next: Panel) {
    setPanel(next)
    minimize(false)
  }

  function close() {
    setPanel(null)
    minimize(dashboard._tag === "Failure")
  }

  useHotkey("Mod+K", () => setOpen(true))

  const dock = [
    { id: "launcher", name: "Applications", action: () => show("Applications") },
    ...shortcuts.slice(0, 5),
    { id: "calendar", name: "Calendar", action: () => show("Calendar") },
    { id: "activity", name: "Activity", action: () => show("Activity") },
    { id: "appearance", name: "Appearance", action: () => show("Appearance") }
  ]
  const active = panel === "Applications" ? "launcher" : panel?.toLowerCase() ?? ""

  return (
    <AppIdentities value={identities}>
      <main
        className="desktop"
        onKeyDown={(event) => {
          if (
            event.key !== "Escape" || open || event.defaultPrevented ||
            document.querySelector("dialog[open],:popover-open")
          ) return
          close()
        }}
        style={{ "--dock-size": size + "px", "--slots": dock.length } as CSSProperties}
      >
        <img className="desk-wall" alt="" draggable={false} src={wallpaper} />
        <h1 className="sr-only">{home?.title ?? home?.name ?? "Home"}</h1>
        <DesktopMenu
          unread={dashboard._tag === "Success" &&
            dashboard.value.inbox.some((item) => item.status.toLowerCase() === "unread")}
          brand={brand}
          image={owner?.image}
          show={show}
          search={() => setOpen(true)}
          resources={resources.length > 0}
          widgets={widgets !== "off"}
          toggleWidgets={() => setWidgets(widgets === "off" ? "on" : "off")}
          hide={() => minimize(true)}
          restore={minimized ? panel : null}
        />
        <div
          className="desk-surface"
          onContextMenu={(event) => {
            if (event.target !== event.currentTarget) return
            event.preventDefault()
            show("Appearance")
          }}
        >
          {widgets !== "off" && !visible && <DesktopClock calendar={() => show("Calendar")} />}
        </div>
        {visible && visible !== "Activity" && (
          <DesktopWindow key={visible} title={visible} close={close} minimize={() => minimize(true)}>
            {visible === "Calendar" && <Calendar />}
            {visible === "Appearance" && (
              <>
                <div className="mb-5 flex items-center justify-between font-medium">
                  Theme<ThemeSwitch className="w-28" />
                </div>
                {settings}
                <label className="flex min-h-9 items-center justify-between">
                  Launch dock apps in separate windows
                  <Switch
                    checked={launch === "window"}
                    onCheckedChange={(value) => setLaunch(value ? "window" : "tab")}
                  />
                </label>
                <button className="mt-3 text-accent" onClick={() => show("Applications")}>
                  Customize individual icons…
                </button>
              </>
            )}
            {visible === "Resources" &&
              resources.map(({ name, href, icon: Icon }) => (
                <a key={name} href={href} className="flex items-center gap-3 rounded-lg p-3 hover:bg-hover">
                  <Icon size={18} />
                  {name}
                  <ArrowUpRight size={16} className="ml-auto" />
                </a>
              ))}
            {visible === "Applications" && (
              <>
                <nav className="grid grid-cols-[repeat(auto-fit,minmax(88px,1fr))] gap-2" aria-label="Apps">
                  {shortcuts.map((app) => (
                    <a
                      key={app.id}
                      href={app.href}
                      className="grid min-w-0 justify-items-center gap-2 rounded-xl p-2 hover:bg-hover"
                      title={app.name}
                    >
                      <span className="size-14">
                        <DesktopIcon {...app} style={style} />
                      </span>
                      <span className="max-w-full truncate">{app.name}</span>
                    </a>
                  ))}
                </nav>
                <h3 className="mt-6 mb-2 font-medium">Customize app</h3>
                <div className="flex flex-wrap gap-1">
                  {shortcuts.map(({ id, name }) => (
                    <button
                      key={id}
                      className="max-w-full truncate rounded-lg bg-field px-3 py-1.5 aria-pressed:bg-accent-solid aria-pressed:text-white"
                      aria-pressed={id === current?.id}
                      onClick={() => select(id)}
                    >
                      {name}
                    </button>
                  ))}
                </div>
                {current && (
                  <div className="mt-4 flex flex-wrap items-center gap-3">
                    <button
                      aria-label={"Pin " + current.name}
                      aria-pressed={current.id === favorite}
                      className="flex items-center gap-2 rounded-lg border border-hairline px-3 py-1.5 text-xs"
                      onClick={() => setFavorite(current.id === favorite ? "" : current.id)}
                    >
                      <StarIcon size={14} fill={current.id === favorite ? "currentColor" : "none"} />
                      {current.id === favorite ? "Unpin" : "Pin first"}
                    </button>
                    <IconPicker
                      key={current.id}
                      id={current.id}
                      preview={preview}
                      onChange={(url) => changeIcons((old) => ({ ...old, [current.id]: url }))}
                    />
                  </div>
                )}
              </>
            )}
          </DesktopWindow>
        )}
        {(visible === "Activity" || open) && (
          <Suspense fallback={null}>
            <Personal
              query={query}
              preview={preview}
              consoleUrl={consoleUrl}
              open={open}
              close={() => setOpen(false)}
              visible={visible === "Activity"}
              dismiss={close}
              minimize={() => minimize(true)}
              entries={[
                ...apps.map(({ id, name, href, icon }) => ({
                  name,
                  href,
                  icon,
                  app: icon && !customMark(id) ? undefined : id
                })),
                ...resources
              ]}
            />
          </Suspense>
        )}
        {!visible && !open && (
          <Glass
            className="quick-find"
            radius={23}
            bevel={7}
            blur={9}
            tint="rgba(22,25,45,.28)"
            style={{ position: "absolute" }}
          >
            <button onClick={() => setOpen(true)}>
              <Search size={16} />Search apps
              <kbd>{/Mac/.test(navigator.platform) ? "⌘ K" : "Ctrl K"}</kbd>
            </button>
          </Glass>
        )}
        <Dock
          windows={launch === "window"}
          items={dock}
          active={active}
          style={style}
          magnify={magnify}
        />
      </main>
    </AppIdentities>
  )
}
