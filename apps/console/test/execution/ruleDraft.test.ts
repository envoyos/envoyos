/** The editor fills in what the apps can tell, so an example or a changed event needs no more answers. */
import { assert, it } from "@effect/vitest"

import { ruleSentence, ruleTriggers, suggestedName } from "../../src/features/execution/model/ruleCatalog.ts"
import { changeTrigger, isComplete, newRule } from "../../src/features/execution/model/ruleDraft.ts"
import { ruleExamples } from "../../src/features/execution/model/ruleExamples.ts"
import { castOf } from "../../src/preview/cast.ts"
import { automationInventory } from "../../src/preview/world/automations.ts"

const { apps, definitions } = automationInventory(castOf("household"), Date.UTC(2026, 11, 22, 9))
const imports = definitions[0]!.definition
const created = ruleTriggers(apps).find((trigger) => trigger.app.id === "journal")!

it("offers examples that can be saved as they are, the app to app one first", () => {
  const examples = ruleExamples(apps)

  assert.deepStrictEqual(examples.map((rule) => suggestedName(apps, rule)), [
    "Create entry in Journal when a file is added in Drive",
    "Notify me when a file is added in Drive",
    "Notify me when an entry is created in Journal"
  ])
  assert.isTrue(examples.every((rule) => isComplete({ ...rule, name: suggestedName(apps, rule) })))
  assert.deepStrictEqual(examples[0]!.steps.map((step) => step._tag), ["scan", "ocr", "operation"])
})

it("offers no example when no app reports events", () => {
  assert.deepStrictEqual(ruleExamples(apps.map((app) => ({ ...app, events: [] }))), [])
})

it("another event keeps the steps it can still run and counts the ones it cannot", () => {
  const { removed, rule } = changeTrigger(apps, imports, created)

  assert.strictEqual(removed, 2)
  assert.deepStrictEqual(rule.steps, [
    { _tag: "approval", id: "approve", minutes: 30 },
    { _tag: "operation", id: "file", app: "journal", operation: "create_entry", version: 1, mapping: {} },
    { _tag: "notify", id: "notify", title: "Document imported" }
  ])
  assert.notProperty(rule, "filter")
})

it("a message the owner did not write follows the event", () => {
  const files = ruleTriggers(apps).find((trigger) => trigger.app.id === "drive")!
  const { rule } = changeTrigger(apps, newRule(files), created)

  assert.deepStrictEqual(rule.steps, [{ _tag: "notify", id: "step_1", title: "An entry is created in Journal" }])
})

it("reads a rule as one sentence", () => {
  assert.strictEqual(
    ruleSentence(apps, imports),
    "When a file is added in Drive and the file media type is application/pdf, scan file, ask me first, " +
      "extract text, create entry in Journal, then notify me."
  )
})
