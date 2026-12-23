// @vitest-environment happy-dom
/** The rule editor says which steps change data or ask the owner, and what a dry run checked. */
import { assert, it } from "@effect/vitest"
import type { Inventory, Rule } from "@envoyos/protocol/Automation"
import { act } from "react"
import { createRoot } from "react-dom/client"

import { RuleEditor } from "../../src/features/execution/components/RuleEditor.tsx"

Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true)

type App = typeof Inventory.Type["apps"][number]

const journal: App = {
  id: "journal",
  publisher: "envoyos",
  name: "Journal",
  revision: 1,
  grants: ["jobs.run"],
  events: [{ name: "journal.entry.created", version: 1, resource: "entry", fields: ["title"] }],
  operations: [
    { name: "find_entry", version: 1, title: "Find entry", risk: "read", input: {}, output: {} },
    {
      name: "publish_entry",
      version: 1,
      title: "Publish entry",
      risk: "write",
      approval: "always",
      input: {},
      output: {}
    }
  ],
  connections: [],
  collections: [],
  roles: []
}

const rule: typeof Rule.Type = {
  name: "Publish new entries",
  source: "journal",
  topic: "journal.entry.created",
  version: 1,
  daily: 25,
  maxCost: 0,
  steps: [
    { _tag: "operation", id: "find", app: "journal", operation: "find_entry", version: 1, mapping: {} },
    { _tag: "approval", id: "ask", minutes: 30 },
    { _tag: "operation", id: "publish", app: "journal", operation: "publish_entry", version: 1, mapping: {} },
    { _tag: "operation", id: "gone", app: "journal", operation: "archive_entry", version: 1, mapping: {} }
  ]
}

const render = (checked: boolean) => {
  const element = document.createElement("div")
  document.body.append(element)
  const root = createRoot(element)

  act(() =>
    root.render(
      <RuleEditor
        apps={[journal]}
        initial={{ id: crypto.randomUUID(), revision: 1, paused: false, definition: rule }}
        cancel={() => {}}
        checked={checked
          ? { rule, preview: { recipients: ["journal"], steps: ["operation", "approval", "operation"], maxCost: 0 } }
          : undefined}
        act={() => {}}
        error=""
        busy={false}
      />
    )
  )

  const headings = [...element.querySelectorAll("h3")].map((heading) => heading.parentElement?.textContent ?? "")
  const status = element.querySelector("[role=status]")?.textContent ?? ""
  act(() => root.unmount())
  element.remove()

  return { headings, status }
}

it("marks the steps that change data or ask each time, and names a step whose operation is gone", () => {
  const { headings } = render(false)

  assert.strictEqual(headings[0], "1Find entry (Journal)")
  assert.include(headings[2], "Asks you each time")
  assert.include(headings[2], "Changes data")
  assert.include(headings[3], "Operation no longer available")
})

it("shows what a dry run of the current draft checked", () => {
  const { status } = render(true)

  assert.include(status, "Pins the current release of Journal.")
  assert.include(status, "2 steps ask you before it runs.")
  assert.include(status, "1 step changes data in an app.")
})
