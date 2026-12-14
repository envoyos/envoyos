/**
 * Personal start page with keyboard access to the installed system hosts.
 * @stability unstable
 * @since 0.0.1
 */
import { useOwner } from "@envoyos/react-host/Owner"
import { installation, origins } from "@envoyos/react/Branding"
import { usePreference } from "@envoyos/react/Preferences"
import { useAtomValue } from "@envoyos/react/Runtime"
import { useHotkey } from "@tanstack/react-hotkeys"
import { type CSSProperties, useEffect, useState } from "react"

import { Switch, ThemeSwitch } from "../components/Controls.tsx"
import { Wallpaper } from "../components/Wallpaper.tsx"
import { useWorkspace, Workspace } from "../components/Workspace.tsx"

import { homeAtom } from "../../../atoms/home.ts"
import { example } from "../../../preview/home.ts"
import Activity from "../components/Activity.tsx"
import { IconPicker, readIcon, useAppearance } from "../components/Appearance.tsx"
import { DesktopIcon } from "../components/DesktopIcon.tsx"
import { DesktopMenu } from "../components/DesktopMenu.tsx"
import { DesktopWindow } from "../components/DesktopWindow.tsx"
import { Dock } from "../components/Dock.tsx"
import { Calendar, CalendarIcon, DesktopWidgets } from "../components/Widgets.tsx"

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
    ...developer ? [{ id: "ui", name: "UI kit", href: kit }] : [],
    ...[...products.values()].map(({ id, name, origin }) => ({ id, name, href: origin })),
    {
      id: "console",
      name: installation?.apps.console?.name ?? "Console",

      href: consoleUrl + suffix
    },
    {
      id: "auth",
      name: installation?.apps.auth?.name ?? "Account",

      href: (local ? "/auth" : hosts.account) + suffix
    }
  ]
  const customMark = (id: string) => installation?.apps[id]?.icon || installation?.apps[id]?.logo
  const resources = [
    ...developer ?
      [
        { name: "Icons", href: kit + "foundations/icons" },
        { name: "Illustrations", href: kit + "foundations/illustrations" }
      ] :
      [],
    ...installation?.docs ? [{ name: "Documentation", href: installation.docs }] : [],
    ...installation?.support ? [{ name: "Support", href: installation.support }] : []
  ]

  const { wallpaper, style, size, magnify, settings } = useAppearance(preview)
  const [widgets, setWidgets] = usePreference(preview ? "home.demo.v1.widgets" : "home.v1.widgets", "on")
  const [launch, setLaunch] = usePreference(preview ? "home.demo.v1.launch" : "home.v1.launch", "tab")
  const workspace = useWorkspace(
    ["activity", "empty", "offline", "loading"].includes(scenario ?? "") ? "Activity" : null
  )
  const { show, close, order, front, hidden, minimize } = workspace
  useEffect(() => {
    if (dashboard._tag === "Failure") show("Activity")
  }, [dashboard._tag])
  const [selected, select] = useState("")
  const [icons, changeIcons] = useState<Record<string, string>>({})
  const brand = installation?.customName ? installation.name : owner?.name ?? "Workspace"
  const catalog = apps.map((app) => {
    const item = identities.get(app.id)
    const registered = item?.origin && item.icon && /^\/[a-zA-Z0-9_-]+\.(?:png|svg|webp)$/.test(item.icon)
      ? new URL(item.icon, item.origin).href :
      customMark(app.id)
    const src = (icons[app.id] ?? readIcon(app.id, preview)) || registered ||
      (app.id === "auth" ? owner?.image ?? undefined : undefined)

    return { ...app, src }
  })
  const shortcuts = catalog.toSorted((a, b) => Number(b.id === favorite) - Number(a.id === favorite))
  const current = shortcuts.find((app) => app.id === selected) ?? shortcuts[0]

  useHotkey("Mod+K", () => setOpen(true))

  const dock = [
    { id: "launcher", name: "Applications", action: () => show("Applications") },
    ...shortcuts.slice(0, 5),
    { id: "calendar", name: "Calendar", action: () => show("Calendar") },
    { id: "activity", name: "Activity", action: () => show("Activity") },
    { id: "appearance", name: "Appearance", action: () => show("Appearance") }
  ]
  const active = order.map((name) => name === "Applications" ? "launcher" : name.toLowerCase())
  return (
    <Workspace value={workspace}>
      <main
        className="desktop"
        onKeyDown={(event) => {
          if (
            event.key !== "Escape" || open || event.defaultPrevented ||
            document.querySelector("dialog[open],:popover-open")
          ) return
          if (front) {
            close(front)
            document.querySelector<HTMLElement>(".dock-slot[data-panel=\"" + front + "\"]")?.focus()
          }
        }}
        style={{ "--dock-size": size + "px", "--slots": dock.length } as CSSProperties}
      >
        <Wallpaper source={wallpaper} className="desk-wall" />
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
          hide={workspace.hide}
          restore={hidden.at(-1) ?? null}
          windows={order}
          front={front}
        />
        <div
          className="desk-surface"
          onContextMenu={(event) => {
            if (event.target !== event.currentTarget) return
            event.preventDefault()
            show("Appearance")
          }}
        >
          {widgets !== "off" && (
            <DesktopWidgets
              show={show}
              counts={dashboard._tag === "Success"
                ? [
                  dashboard.value.inbox.filter((item) => item.status.toLowerCase() === "unread").length,
                  dashboard.value.approvals.length,
                  dashboard.value.runs.length
                ]
                : null}
            />
          )}
          <nav aria-label="Desktop shortcuts" className="desk-shortcuts">
            {shortcuts.slice(0, 4).map((app) => (
              <a
                key={app.id}
                href={app.href}
                onClick={(event) => {
                  if (event.detail === 1 && matchMedia("(hover:hover)").matches && !event.metaKey && !event.ctrlKey) {
                    event.preventDefault()
                    event.currentTarget.focus()
                  }
                }}
              >
                <span className="block size-14">
                  <DesktopIcon {...app} style={style} />
                </span>
                <span>{app.name}</span>
              </a>
            ))}
          </nav>
        </div>
        {order.map((visible) =>
          visible === "Activity" ?
            null :
            (
              <DesktopWindow
                key={visible}
                title={visible}
                close={() => close(visible)}
                minimize={() => minimize(visible)}
              >
                {visible === "Calendar" && <Calendar />}
                {visible === "Appearance" && (
                  <>
                    <nav aria-label="Desktop settings" className="desk-sidebar">
                      <div className="flex items-center gap-2 px-1 pb-4">
                        <span className="size-9 shrink-0">
                          {owner?.image
                            ? <img className="size-full rounded-full" alt="" src={owner.image} />
                            : <DesktopIcon id="auth" name={brand} style="color" />}
                        </span>
                        <span className="truncate font-semibold">{brand}</span>
                      </div>
                      {(["Appearance", "Applications", "Calendar", "Activity"] as const).map((name) => (
                        <button
                          key={name}
                          aria-current={name === "Appearance" ? "page" : undefined}
                          onClick={() => show(name)}
                        >
                          <span className="size-5">
                            {name === "Calendar"
                              ? <CalendarIcon />
                              : (
                                <DesktopIcon
                                  id={name === "Applications" ? "launcher" : name.toLowerCase()}
                                  name={name}
                                  style="color"
                                />
                              )}
                          </span>
                          {name}
                        </button>
                      ))}
                      <div className="mb-1 mt-4 px-2 text-xs font-semibold text-fg-muted">Shortcuts</div>
                      {shortcuts.map((app) => (
                        <a key={app.id} href={app.href}>
                          <span className="size-5 shrink-0">
                            <DesktopIcon {...app} style={style} />
                          </span>
                          <span className="truncate">{app.name}</span>
                        </a>
                      ))}
                    </nav>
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
                    <button className="glass-action mt-3 px-3" onClick={() => show("Applications")}>
                      Customize individual icons…
                    </button>
                  </>
                )}
                {visible === "Resources" &&
                  resources.map(({ name, href }) => (
                    <a key={name} href={href} className="flex items-center gap-3 rounded-lg p-3 hover:bg-hover">
                      {name}
                      <span aria-hidden className="ml-auto">↗</span>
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
                          <span aria-hidden>{current.id === favorite ? "★" : "☆"}</span>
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
            )
        )}
        {(order.includes("Activity") || open) && (
          <Activity
            query={query}
            preview={preview}
            consoleUrl={consoleUrl}
            open={open}
            close={() => setOpen(false)}
            visible={order.includes("Activity")}
            dismiss={() => close("Activity")}
            minimize={() => minimize("Activity")}
            entries={[...catalog, ...resources]}
          />
        )}
        <Dock
          windows={launch === "window"}
          items={dock}
          active={active}
          style={style}
          magnify={magnify}
        />
      </main>
    </Workspace>
  )
}
