// @vitest-environment happy-dom
import { it } from "@effect/vitest"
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
import { scenarioIds } from "../../src/preview/cast.ts"
import { serverLayer } from "../../src/preview/install.ts"
import { pages } from "../../src/preview/panel/pages.ts"
import type { World } from "../../src/preview/world/World.ts"

// Pages whose reads a domain has not simulated yet, by the page key their path starts with. Each domain removes its
// own entries as it simulates them, and the route test then opens those pages too.
const pendingA: ReadonlyArray<Page> = [
  // Domain A: platform, settings and overview. Each waits on another domain's reads.
  // /applications/tide reads execution.runs, events.list and schedules.list (B) and intelligence.profiles (C).
  "applications",
  // telemetry.infrastructure (C).
  "infrastructure",
  // integrations.registrations and telemetry.delivery (C).
  "services"
]

const pendingB: ReadonlyArray<Page> = [
  // Domain B: execution, activity, access and data
  "automations",
  "workflows",
  "runs",
  "schedules",
  "queues",
  "events",
  "approvals",
  "activity",
  "inbox",
  "guests",
  "shares",
  "sessions",
  "devices",
  "credentials",
  "audit",
  "storage",
  "uploads",
  "cache",
  "search",
  "backups",
  "retention",
  "database"
]

const pendingC: ReadonlyArray<Page> = [
  // Domain C: observability, intelligence and connections
  "logs",
  "traces",
  "metrics",
  "errors",
  "usage",
  "models",
  "providers",
  "ai-access",
  "agents",
  "agent-runs",
  "budgets",
  "mcp",
  "accounts",
  "bindings",
  "integrations",
  "executions",
  "webhooks"
]

const pending = new Set<string>([...pendingA, ...pendingB, ...pendingC])

const keyOf = (path: string) => path.split("?")[0]!.split("/")[1] || "overview"

const now = Date.UTC(2026, 11, 22, 9)
const quiet = 30

Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true)

// Render the real Console at the page's path over the preview transport, and wait until no request has been in flight
// for a while. The transport records every defect and `unsimulated` hit the page's reads caused.
const visit = Effect.fnUntraced(function*(page: Pages.Page, scenario: string) {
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

  yield* Effect.promise(async () => {
    await act(async () => {
      root.render(createElement(Console, {
        create: () => operator,
        scenario,
        origin: "",
        denied: createElement("p", null, "Denied"),
        controls: null
      }))
    })

    for (let idle = 0; idle < 3;) {
      await act(() => new Promise((resolve) => setTimeout(resolve, quiet)))
      idle = inFlight === 0 ? idle + 1 : 0
    }

    await act(async () => root.unmount())
    operator.runtime.revoke()
    element.remove()
  })
})

// One test per scenario and navigation section, so each stays short as the domains add pages.
const sections = [...groups.map(([section]) => section as string), "Sessions"]

for (const scenario of scenarioIds) {
  for (const section of sections) {
    it.effect(
      scenario + ": " + section + " pages render without a defect or an unsimulated read",
      () =>
        Testing.checkRoutes({
          scenarios: [scenario],
          layer: (current) => serverLayer(current, now),
          pages: (world: World) =>
            pages(world).filter((group) => group.title === section).map((group) => ({
              ...group,
              pages: group.pages.filter((page) => !pending.has(keyOf(page.path)))
            })),
          visit
        })
    )
  }
}
