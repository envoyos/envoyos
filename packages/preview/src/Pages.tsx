/**
 * Every page of an app, for the panel's Go to list and the route test. Each app writes `preview/panel/pages.ts` as a
 * `PageList`: the page's address, the session it needs and the state it is best reviewed in. Record pages take their
 * ids from the world, so they always open a record that exists.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomSet, useAtomValue } from "@effect/atom-react"
import { ArrowRightIcon } from "@envoyos/ui/icons"
import { useEffect, useState } from "react"

import { configureAtom, settingsAtom, stateAtom } from "./PanelAtoms.ts"

/**
 * One page. `session` is the session it needs, one the app's server understands; opening the page switches to it.
 * `hint` says which state shows the page best and where the panel sets it.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Page {
  readonly label: string
  readonly path: string
  readonly session?: string | undefined
  readonly hint?: string | undefined
}

/**
 * A titled group of pages, such as one part of the navigation.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface PageGroup {
  readonly title: string
  readonly pages: ReadonlyArray<Page>
}

/**
 * Every page, built from the current world.
 *
 * ```ts
 * export const pages: PageList<World> = (world) => [
 *   { title: "Runs", pages: [{ label: "All runs", path: "/runs" }, { label: "A run", path: "/runs/" + world.runs[0]!.id }] }
 * ]
 * ```
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type PageList<World> = (world: World) => ReadonlyArray<PageGroup>

/**
 * The Go to list. `navigate` moves the app's router, which keeps unsaved preview state that a full load would not
 * need anyway; without it the page loads afresh.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Pages<World>({ pages, navigate }: {
  readonly pages: PageList<World>
  readonly navigate?: ((path: string) => void) | undefined
}) {
  const state = useAtomValue(stateAtom)
  const settings = useAtomValue(settingsAtom)
  const configure = useAtomSet(configureAtom)
  const [here, setHere] = useState(() => location.pathname)

  useEffect(() => {
    const moved = () => setHere(location.pathname)

    window.addEventListener("popstate", moved)
    return () => window.removeEventListener("popstate", moved)
  }, [])

  const go = (page: Page) => {
    if (page.session && page.session !== settings.session) {
      const session = page.session
      configure({ session })
    }

    if (navigate) navigate(page.path)
    else location.assign(page.path)
    setHere(page.path.split("?")[0]!)
  }

  return pages(state.world as World).map((group) => (
    <section key={group.title} className="grid gap-1 border-b border-hairline py-3 last:border-b-0">
      <h3 className="pb-1 text-xs font-medium text-fg-subtle">{group.title}</h3>
      {group.pages.map((page) => (
        <button
          key={page.label}
          type="button"
          aria-current={page.path.split("?")[0] === here ? "page" : undefined}
          onClick={() => go(page)}
          className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 rounded-md px-2.5 py-1.5 text-start hover:bg-hover active:bg-pressed aria-current:bg-selected focus-ring"
        >
          <span className="truncate text-[13px] text-fg">{page.label}</span>
          <ArrowRightIcon size={13} className="text-fg-subtle" />
          {(page.hint || page.session && page.session !== settings.session) && (
            <span className="col-span-2 text-xs text-fg-muted">
              {page.session && page.session !== settings.session ? "Opens as " + page.session + ". " : ""}
              {page.hint}
            </span>
          )}
        </button>
      ))}
    </section>
  ))
}
