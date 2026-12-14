/**
 * The activity list and launcher observe the same personal summary.
 * @stability unstable
 * @since 0.0.1
 */
import { Glass } from "@envoyos/glass-ui"
import { origins } from "@envoyos/react/Branding"
import { usePreference } from "@envoyos/react/Preferences"
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"

import type { homeAtom } from "../../../atoms/home.ts"
import { Switch } from "./Controls.tsx"
import { DesktopWindow } from "./DesktopWindow.tsx"
import { type Entry, Spotlight } from "./Spotlight.tsx"

interface Props {
  readonly visible: boolean
  readonly dismiss: () => void
  readonly minimize: () => void
  readonly preview: boolean
  readonly query: typeof homeAtom
  readonly consoleUrl: string
  readonly entries: ReadonlyArray<Entry>
  readonly open: boolean
  readonly close: () => void
}

/**
 * Preview and live data share layout and keyboard behavior.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function Activity(
  { query, preview, consoleUrl, entries, open, close, visible, dismiss, minimize }: Props
) {
  const prefix = preview ? "home.demo.v1." : "home.v1."
  const [hidden, setHidden] = usePreference(prefix + "hidden", "", "list")
  const [order, setOrder] = usePreference(prefix + "order", "", "list")
  const [density, setDensity] = usePreference(prefix + "density", "comfortable")
  const [pin, setPin] = usePreference(prefix + "pin", "")
  const result = useAtomValue(query)
  const refresh = useAtomRefresh(query)

  const { apps, inbox, approvals, runs, machines } = result._tag === "Success"
    ? result.value
    : { apps: [], inbox: [], approvals: [], runs: [], machines: [] }
  const groups = [
    [
      "Applications",
      "applications",
      apps.map((app) => ({ id: app.id, title: app.name, status: app.host, href: app.origin ?? "https://" + app.host }))
    ],
    ["Approvals", "approvals", approvals],
    ["Inbox", "inbox", inbox],
    ["Recent runs", "runs", runs],
    [
      "Machines",
      "machines",
      machines.map((machine) => ({
        id: machine.id,
        title: machine.name,
        status: machine.draining
          ? "Draining"
          : machine.heartbeat
          ? new Date(machine.heartbeat).toLocaleString()
          : "No heartbeat"
      }))
    ]
  ] as const
  const saved = order.split(",")
  const position = (page: string) => saved.includes(page) ? saved.indexOf(page) : saved.length
  const widgets = groups.toSorted((a, b) => position(a[1]) - position(b[1]))
  const links = widgets.map(([name, page, items]) => {
    const url = consoleUrl + page
    return {
      name,
      page,
      href: url + (preview ? "?preview" : ""),
      items: items.map((item) => {
        const href = "href" in item && typeof item.href === "string"
          ? item.href
          : url + "?" + new URLSearchParams({ ...preview ? { preview: "workspace" } : {}, id: item.id })
        return { ...item, href }
      }).toSorted((a, b) => Number(b.href === pin) - Number(a.href === pin))
    }
  })
  const matches = links.flatMap((group) =>
    group.items.filter((item) => !entries.some((entry) => entry.href === item.href)).map((item) => ({
      name: group.name + " · " + item.title,
      href: item.href
    }))
  )

  function move(index: number, step: number) {
    const ids = links.map((link) => link.page)
    const [item] = ids.splice(index, 1)
    if (item) ids.splice(index + step, 0, item)
    setOrder(ids.join(","))
  }

  return (
    <>
      {open && <Spotlight entries={[...entries, ...matches]} close={close} />}
      {visible && (
        <DesktopWindow title="Activity" close={dismiss} minimize={minimize}>
          {result._tag === "Initial" ?
            <p role="status" className="mt-8 text-fg-muted">Loading activity…</p> :
            result._tag === "Failure" ?
            (
              <div className="mt-8 flex flex-wrap items-center gap-3 rounded-lg border border-hairline p-4 text-fg-muted">
                <p role="status" className="mr-auto">Activity is unavailable.</p>
                {!preview && (
                  <a className="text-fg hover:underline" href={origins("home").api + "/system/login?destination=home"}>
                    Sign in to view activity
                  </a>
                )}
                <button
                  className="glass-action"
                  onClick={() => preview ? location.assign("?preview=activity") : refresh()}
                >
                  Retry
                </button>
              </div>
            ) :
            (
              <section aria-label="Activity">
                <div className="relative text-xs text-fg-muted">
                  <button
                    onClick={refresh}
                    disabled={result.waiting}
                    className="glass-action absolute top-0 left-0 disabled:opacity-50"
                  >
                    Refresh
                  </button>
                  <details>
                    <summary className="glass-action ml-auto w-fit">Customize</summary>
                    <Glass
                      radius={15}
                      blur={12}
                      bevel={5}
                      tint="color-mix(in srgb, var(--color-popover) 55%, transparent)"
                      fallback="var(--color-popover)"
                      className="mt-3 px-3 py-2.5 text-fg"
                    >
                      {links.map(({ page, name }, index) => (
                        <div key={page} className="flex h-8 items-center gap-2">
                          <label className="flex flex-1 items-center gap-2">
                            <Switch
                              checked={!hidden.split(",").includes(page)}
                              onCheckedChange={(enabled) =>
                                setHidden(
                                  [
                                    ...hidden.split(",").filter((id) => id && id !== page),
                                    ...enabled ? [] : [page]
                                  ].join(",")
                                )}
                            />
                            {name}
                          </label>
                          <button
                            className="size-6 rounded hover:bg-hover disabled:opacity-30"
                            disabled={index === 0}
                            aria-label={"Move " + name + " up"}
                            onClick={() => move(index, -1)}
                          >
                            ↑
                          </button>
                          <button
                            className="size-6 rounded hover:bg-hover disabled:opacity-30"
                            disabled={index === links.length - 1}
                            aria-label={"Move " + name + " down"}
                            onClick={() => move(index, 1)}
                          >
                            ↓
                          </button>
                        </div>
                      ))}
                      <div className="mt-2 flex justify-between border-t border-hairline pt-3">
                        <label className="flex items-center gap-2">
                          <Switch
                            checked={density === "compact"}
                            onCheckedChange={(enabled) => setDensity(enabled ? "compact" : "comfortable")}
                          />Compact
                        </label>
                        <button
                          onClick={() => {
                            setOrder("")
                            setHidden("")
                            setDensity("comfortable")
                            setPin("")
                          }}
                        >
                          Reset
                        </button>
                      </div>
                    </Glass>
                  </details>
                </div>
                {links.filter((link) => !hidden.split(",").includes(link.page)).map(({ page, name, items, href }) => (
                  <section key={page} className="mt-5">
                    <h3 className="mb-1 border-b border-hairline pb-1 text-xs font-semibold text-fg-muted">
                      <a href={href} className="hover:text-fg">{name} · {items.length}</a>
                    </h3>
                    {items.length === 0 ?
                      (
                        <p className="py-2 text-fg-muted">
                          {page === "applications"
                            ? (
                              <a className="hover:underline" href={href}>
                                No apps installed. Open Applications in Console
                              </a>
                            )
                            : page === "approvals"
                            ? "Nothing awaiting approval"
                            : "No " + name.toLowerCase()}
                        </p>
                      ) :
                      items.slice(0, 4).map((item) => (
                        <div
                          key={item.id}
                          data-compact={density === "compact"}
                          className="-mx-2 flex h-10 items-center gap-2 rounded-lg px-2 hover:bg-hover data-[compact=true]:h-8"
                        >
                          <a href={item.href} className="flex h-full min-w-0 flex-1 items-center justify-between gap-3">
                            <span className="truncate">{item.title}</span>
                            <span className="truncate text-xs text-fg-muted">{item.status}</span>
                          </a>
                          <button
                            className="grid size-7 place-items-center rounded-lg text-fg-muted hover:bg-hover aria-pressed:text-accent"
                            aria-label={"Pin " + item.title}
                            aria-pressed={item.href === pin}
                            onClick={() => setPin(item.href === pin ? "" : item.href)}
                          >
                            <svg
                              aria-hidden="true"
                              width="15"
                              height="15"
                              viewBox="0 0 20 20"
                              stroke="currentColor"
                              strokeLinejoin="round"
                              strokeWidth="1.4"
                              fill={item.href === pin ? "currentColor" : "none"}
                            >
                              <path d="m10 1.7 2.6 5.4 6 .9-4.3 4.3 1 6L10 15.4l-5.3 2.9 1-6L1.4 8l6-.9Z" />
                            </svg>
                          </button>
                        </div>
                      ))}
                  </section>
                ))}
              </section>
            )}
        </DesktopWindow>
      )}
    </>
  )
}
