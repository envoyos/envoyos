/**
 * Render Console pages over the preview transport and fail on a defect, an unsimulated read, or a page that settles
 * broken: a load failure, a skeleton still loading, or an error React reports. Each route test file checks one
 * navigation section, or one part of a large one, so the files run in parallel and stay short.
 */
import { it, vi } from "@effect/vitest"
import * as Live from "@envoyos/preview/Live"
import type * as Pages from "@envoyos/preview/Pages"
import * as Store from "@envoyos/preview/Store"
import * as Testing from "@envoyos/preview/Testing"
import * as Transport from "@envoyos/preview/Transport"
import { liveSourceAtom } from "@envoyos/react/Live"
import { Effect } from "effect"
import { act, createElement } from "react"
import { createRoot } from "react-dom/client"

import { Console } from "../../src/App.tsx"
import { groups, type Page } from "../../src/features/shell/model/pages.ts"
import { bind } from "../../src/lib/atomRegistry.ts"
import { type Scenario, scenarioIds } from "../../src/preview/cast.ts"
import { serverLayer } from "../../src/preview/install.ts"
import { pageEntries, pages } from "../../src/preview/panel/pages.ts"
import type { World } from "../../src/preview/world/World.ts"

const now = Date.UTC(2026, 11, 22, 9)
const unknownId = "00000000-0000-4000-8000-000000000000"
const quiet = 30

Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true)

// One test opens every page of a section. A timed-out render keeps running into the next file and fails that one too.
const sectionTimeout = 60_000

// A skeleton or busy region in the page.
const loadingMark = "main [role=status][aria-label^=\"Loading\"], main [aria-busy=\"true\"]"

// A page settles within this, or `rendered` reports what it still loads.
const settleBy = 5_000

// A settled page that shows a load failure, including the route's error component, or a skeleton that never resolved,
// is broken even when every read succeeded: a fixture the client cannot decode renders exactly that.
const rendered = (element: HTMLElement) => {
  const failure = [...element.querySelectorAll("[role=alert]")]
    .map((alert) => (alert.querySelector("h2") ?? alert).textContent?.trim() ?? "")
    .find((text) => text.startsWith("Couldn’t load") || text.startsWith("You’re offline"))
  if (failure !== undefined) throw new Error("The page shows a load failure: " + failure.slice(0, 160))

  const loading = element.querySelector(loadingMark)
  if (loading) throw new Error("The page is still loading: " + (loading.getAttribute("aria-label") ?? "busy"))
}

// Render the real Console at the page's path over the preview transport, and wait until no request has been in flight
// and no skeleton has shown for a while. The transport records every defect and `unsimulated` hit the page's reads caused. React reports a
// render error it caught through `console.error`, so any call fails the page. `inspect` reads the settled page before
// it unmounts.
const visit = Effect.fnUntraced(function*(
  page: Pages.Page,
  scenario: Scenario,
  inspect: (element: HTMLElement) => void = rendered
) {
  const transport = yield* Transport.Transport
  const { cast } = yield* Store.read<World>()
  let inFlight = 0
  const fetch: typeof globalThis.fetch = (input, init) => {
    inFlight++
    return transport.fetch(input, init).finally(() => inFlight--)
  }
  const operator = bind(cast.owner.id, "preview", { _tag: "Preview", fetch })
  operator.runtime.registry.set(liveSourceAtom, yield* Live.source)

  history.replaceState(null, "", page.path)
  const element = document.createElement("div")
  document.body.append(element)
  const root = createRoot(element)

  const errors = vi.spyOn(console, "error")
  const reported: Array<string> = []

  yield* Effect.promise(async () => {
    await act(async () => {
      root.render(createElement(Console, {
        create: () => operator,
        scenario,
        origin: "",
        hourCycle: "h23",
        denied: createElement("p", null, "Denied"),
        controls: null
      }))
    })

    // A lazy screen chunk loads with no request in flight, so a page still showing a skeleton has not settled yet.
    const deadline = performance.now() + settleBy
    for (let idle = 0; idle < 3;) {
      await act(() => new Promise((resolve) => setTimeout(resolve, quiet)))
      const loading = !!element.querySelector(loadingMark) && performance.now() < deadline
      idle = inFlight === 0 && !loading ? idle + 1 : 0
    }

    try {
      inspect(element)
    } finally {
      await act(async () => root.unmount())
      operator.runtime.revoke()
      element.remove()
    }
  }).pipe(Effect.ensuring(Effect.sync(() => {
    for (const values of errors.mock.calls) {
      reported.push(values.map((value) => value instanceof Error ? value.message : String(value)).join(" "))
    }
    errors.mockRestore()
  })))

  if (reported.length) return yield* Effect.die(new Error("React reported an error: " + reported[0]!.slice(0, 240)))
})

const check = (
  scenario: Scenario,
  list: Pages.PageList<World>,
  inspect?: (page: Pages.Page) => (element: HTMLElement) => void
) =>
  Testing.checkRoutes({
    scenarios: [scenario],
    layer: (current) => serverLayer(current, now),
    pages: list,
    visit: (page, current) => visit(page, current, inspect?.(page))
  })

/**
 * One test per scenario that opens the pages of a navigation section: every page with `only` absent, the listed
 * pages with `only`, or the pages it leaves out with `except`. A section split across files names the same pages in
 * `only` and `except`, so a page added to the section is checked by the `except` file.
 */
export const checkSection = (
  section: string,
  { only, except }: { readonly only?: ReadonlyArray<Page>; readonly except?: ReadonlyArray<Page> } = {}
) => {
  const entries = groups.find(([name]) => name === section)?.[1]
  const keys = entries?.flatMap(([page]) =>
    (only === undefined || only.includes(page)) && !except?.includes(page) ? [page] : []
  )
  const list: Pages.PageList<World> = entries === undefined
    ? (world) => pages(world).filter((group) => group.title === section)
    : (world) => [{
      title: section,
      pages: (entries ?? []).flatMap(([page, label]) => keys?.includes(page) ? pageEntries(world, page, label) : [])
    }]
  const part = only ? " (" + only.join(", ") + ")" : except ? " (except " + except.join(", ") + ")" : ""

  for (const scenario of scenarioIds) {
    it.effect(
      scenario + ": " + section + part + " pages render without a defect or an unsimulated read",
      () => check(scenario, list),
      sectionTimeout
    )
  }
}

// A missing record and an unknown path keep the navigation and offer a way back, instead of a page outside the shell.
const insideShell = (back: string) => (element: HTMLElement) => {
  const navigation = element.querySelector("nav[aria-label=\"Console\"]")
  const links = [...element.querySelectorAll("main a")].map((link) => link.textContent)

  if (!navigation?.querySelector("a")) throw new Error("The navigation has no links")
  if (!links.includes(back)) throw new Error("No \"" + back + "\" link in " + JSON.stringify(links))
}

/**
 * The not-found pages, which also check that a missing run and an unknown page keep the shell and a way back.
 */
export const checkNotFound = () => {
  checkSection("Not found")

  it.effect("household: a missing run and an unknown page render inside the shell with a way back", () =>
    check(
      "household",
      (world) => pages(world).filter((group) => group.title === "Not found"),
      (page) => insideShell(page.path.startsWith("/runs/") ? "Back to runs" : "Go to the overview")
    ))
}

// The page links to the first page of devices, inside the shell.
const latestDevices = (element: HTMLElement) => {
  const links = [...element.querySelectorAll("main a")].map((link) => link.textContent)
  if (!links.includes("Go to the latest devices")) throw new Error("No first page link in " + JSON.stringify(links))
}

/**
 * A list page whose `before` cursor the server no longer knows, and a device that is not on the page, offer the first
 * page instead of a failure or an empty inspector.
 */
export const checkStaleCursor = () => {
  it.effect("household: a devices page with an unknown cursor links to the first page", () =>
    check(
      "household",
      () => [{ title: "Stale cursor", pages: [{ label: "Devices", path: "/devices?before=" + unknownId }] }],
      () => latestDevices
    ))

  it.effect("household: a device that is not on the page links to the first page", () =>
    check(
      "household",
      () => [{ title: "Unlisted device", pages: [{ label: "Device", path: "/devices/" + unknownId }] }],
      () => latestDevices
    ))
}
