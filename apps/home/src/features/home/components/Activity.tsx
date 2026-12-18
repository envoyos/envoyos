/**
 * The activity list and launcher observe the same personal summary.
 * @stability unstable
 * @since 0.0.1
 */
import { Launcher } from "@envoyos/react-host/Launcher"
import { usePreference } from "@envoyos/react/Access"
import { origins } from "@envoyos/react/Branding"
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { StarIcon } from "@envoyos/ui/icons"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { type ComponentProps, useLayoutEffect, useRef } from "react"

import { type homeAtom, signedOut } from "../../../atoms/home.ts"

interface Props {
  readonly preview: boolean
  readonly query: typeof homeAtom
  readonly consoleUrl: string
  readonly entries?: ComponentProps<typeof Launcher>["entries"]
  readonly show?: (id: string) => void
  readonly close?: () => void
}

/**
 * Preview and live data share layout and keyboard behavior.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function Activity({ query, preview, consoleUrl, entries = [], show, close }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const prefix = preview ? "home.demo.v1." : "home.v1."
  const [hidden, setHidden] = usePreference(prefix + "hidden", "", "list")
  const [order, setOrder] = usePreference(prefix + "order", "", "list")
  const [density, setDensity] = usePreference(prefix + "density", "comfortable")
  const [pin, setPin] = usePreference(prefix + "pin", "")
  const result = useAtomValue(query)
  const refresh = useAtomRefresh(query)

  useLayoutEffect(() => {
    if (close) dialog.current?.showModal()
  }, [close])

  const snapshot = Option.getOrUndefined(AsyncResult.value(result))
  const { apps, inbox, approvals, runs, machines } = snapshot ??
    { apps: [], inbox: [], approvals: [], runs: [], machines: [] }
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
      section: group.name,
      name: item.title,
      href: item.href
    }))
  )

  function move(index: number, step: number) {
    const ids = links.map((link) => link.page)
    const [item] = ids.splice(index, 1)
    if (item) ids.splice(index + step, 0, item)
    setOrder(ids.join(","))
  }

  if (close && show) {
    return (
      <Launcher
        dialog={dialog}
        onClose={close}
        entries={[...entries, ...matches].filter((item, i, list) =>
          list.findIndex((other) => other.href === item.href) === i
        )}
        actions={[
          ["Applications", "launcher"],
          ["Personalization", "settings"],
          ["New folder", "new:folder"],
          ["New shortcut", "new:link"],
          ["Activity", "activity"],
          ["Calendar", "calendar"]
        ].map(([name, id]) => ({
          name,
          run: () => {
            close()
            show(id)
          }
        }))}
      />
    )
  }
  return (
    <>
      {result._tag === "Initial" ?
        <p role="status" className="mt-8 text-fg-muted">Loading activity…</p> :
        result._tag === "Failure" && !snapshot ?
        (
          <div className="mt-8 flex flex-wrap items-center gap-3 rounded-lg border border-hairline p-4 text-fg-muted">
            <p role="status" className="mr-auto">Activity is unavailable.</p>
            {query === signedOut && (
              <a className="text-fg hover:underline" href={origins("home").api + "/system/login?destination=home"}>
                Sign in to view activity
              </a>
            )}
            {query !== signedOut && (
              <button
                className="rounded-md bg-field px-3 py-1.5 text-fg hover:bg-hover"
                onClick={() => preview ? location.assign("?preview=activity") : refresh()}
              >
                Retry
              </button>
            )}
          </div>
        ) :
        (
          <section aria-label="Activity" className="mt-0">
            <div className="flex flex-wrap items-center gap-3 text-xs text-fg-muted">
              <h2 className="mr-auto text-xs font-medium text-fg-muted">Workspace overview</h2>
              {result._tag === "Failure" && <span role="status">Showing the last update.</span>}
              <button onClick={refresh} disabled={result.waiting} className="hover:text-fg disabled:opacity-50">
                Refresh
              </button>
              <details className="relative">
                <summary className="cursor-pointer hover:text-fg">Customize</summary>
                <div className="absolute right-0 z-10 mt-2 w-60 rounded-lg border border-hairline bg-popover p-3 shadow-menu">
                  {links.map(({ page, name }, index) => (
                    <div key={page} className="flex h-8 items-center gap-2">
                      <label className="flex flex-1 items-center gap-2">
                        <input
                          type="checkbox"
                          checked={!hidden.split(",").includes(page)}
                          onChange={(event) =>
                            setHidden(
                              [
                                ...hidden.split(",").filter((id) => id && id !== page),
                                ...event.target.checked ? [] : [page]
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
                      <input
                        type="checkbox"
                        checked={density === "compact"}
                        onChange={(event) => setDensity(event.target.checked ? "compact" : "comfortable")}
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
                </div>
              </details>
            </div>
            {links.filter((link) => !hidden.split(",").includes(link.page)).map(({ page, name, items, href }) => (
              <section key={page} className="mt-5">
                <h3 className="mb-1 text-xs font-medium text-fg-muted">
                  <a href={href} className="hover:text-fg">{name} ({items.length})</a>
                </h3>
                {items.length === 0 ?
                  (
                    <p className="py-2 text-fg-muted">
                      {page === "applications"
                        ? <a className="hover:underline" href={href}>No apps installed. Open Applications in Console</a>
                        : page === "approvals"
                        ? "Nothing awaiting approval"
                        : "No " + name.toLowerCase()}
                    </p>
                  ) :
                  items.slice(0, 4).map((item) => (
                    <div
                      key={item.id}
                      data-compact={density === "compact"}
                      className="group -mx-2 flex h-10 items-center gap-2 rounded-md px-2 hover:bg-hover data-[compact=true]:h-8"
                    >
                      <a href={item.href} className="flex h-full min-w-0 flex-1 items-center justify-between gap-3">
                        <span className="truncate">{item.title}</span>
                        <span className="truncate text-xs text-fg-muted">{item.status}</span>
                      </a>
                      <button
                        className="size-7 rounded text-icon-muted hover:bg-pressed aria-pressed:text-accent"
                        aria-label={"Pin " + item.title}
                        aria-pressed={item.href === pin}
                        onClick={() => setPin(item.href === pin ? "" : item.href)}
                      >
                        <StarIcon size={14} className="mx-auto" fill={item.href === pin ? "currentColor" : "none"} />
                      </button>
                    </div>
                  ))}
              </section>
            ))}
          </section>
        )}
    </>
  )
}
