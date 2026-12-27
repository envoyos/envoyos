// @vitest-environment happy-dom
/** The rule editor says which steps change data or ask the owner, and saves without a check first. */
import { assert, it } from "@effect/vitest"
import type { Change, Inventory, Rule } from "@envoyos/protocol/Automation"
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
  name: "",
  source: "journal",
  topic: "journal.entry.created",
  version: 1,
  daily: 25,
  maxCost: 0,
  steps: [
    { _tag: "operation", id: "find", app: "journal", operation: "find_entry", version: 1, mapping: {} },
    { _tag: "approval", id: "ask", minutes: 30 },
    { _tag: "operation", id: "publish", app: "journal", operation: "publish_entry", version: 1, mapping: {} }
  ]
}

const gone: typeof Rule.Type.steps[number] = {
  _tag: "operation",
  id: "gone",
  app: "journal",
  operation: "archive_entry",
  version: 1,
  mapping: {}
}

const render = (draft: typeof Rule.Type, checked = false) => {
  const sent: Array<typeof Change.Type> = []
  const element = document.createElement("div")
  document.body.append(element)
  const root = createRoot(element)

  act(() =>
    root.render(
      <RuleEditor
        apps={[journal]}
        draft={draft}
        saved={undefined}
        cancel={() => {}}
        checked={checked
          ? {
            rule: draft,
            preview: { recipients: ["journal"], steps: ["operation", "approval", "operation"], maxCost: 0 }
          }
          : undefined}
        act={(change) => sent.push(change)}
        error=""
        busy={false}
      />
    )
  )

  const steps = [...element.querySelectorAll("li")].map((step) => step.textContent)
  const status = element.querySelector("[role=status]")?.textContent ?? ""
  const save = [...element.querySelectorAll("button")].find((button) => button.textContent === "Save automation")
  act(() => save?.click())
  act(() => root.unmount())
  element.remove()

  return { sent, status, steps }
}

it("marks the steps that change data or ask each time, and names a step whose operation is gone", () => {
  const { sent, steps } = render({ ...rule, steps: [...rule.steps, gone] })

  assert.include(steps[0], "Find entry")
  assert.include(steps[2], "Asks you each time")
  assert.include(steps[2], "Changes data")
  assert.include(steps[3], "This is no longer available.")
  assert.deepStrictEqual(sent, [])
})

it("saves without a check first, under a name made from the rule", () => {
  const { sent } = render(rule)

  assert.deepStrictEqual(sent, [{
    _tag: "save",
    revision: 0,
    definition: { ...rule, name: "Publish entry in Journal when an entry is created in Journal" }
  }])
})

it("shows what a check of the current draft found", () => {
  const { status } = render(rule, true)

  assert.include(status, "Pins the current release of Journal.")
  assert.include(status, "2 steps ask you before it runs.")
  assert.include(status, "1 step changes data in an app.")
})
