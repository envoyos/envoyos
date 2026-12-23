/** Removing an automation step keeps references to the other steps, since references name steps by id. */
import { assert, it } from "@effect/vitest"
import type { Rule, Step } from "@envoyos/protocol/Automation"

import { catalogOptionId, nextStepId, removeStep } from "../src/features/execution/model/ruleSteps.ts"

const ocr = (id: string): typeof Step.Type => ({ _tag: "ocr", id, collection: "documents", consent: false })

const rule = (...steps: ReadonlyArray<typeof Step.Type>): typeof Rule.Type => ({
  name: "Summarize scans",
  source: "drive",
  topic: "storage.object.created",
  version: 1,
  filter: { field: "event.mediaType", equals: "application/pdf" },
  daily: 25,
  maxCost: 0,
  steps
})

const generate = (field: string): typeof Step.Type => ({
  _tag: "generate",
  id: "summary",
  role: "summary",
  privacy: "private",
  field
})

const operation = (mapping: Record<string, string>): typeof Step.Type => ({
  _tag: "operation",
  id: "file",
  app: "journal",
  operation: "file_entry",
  version: 1,
  mapping
})

it("removing a step keeps references to the other steps", () => {
  const next = removeStep(rule(ocr("first"), ocr("second"), ocr("third"), generate("second.text")), 0)

  assert.deepStrictEqual(next, rule(ocr("second"), ocr("third"), generate("second.text")))
})

it("removing the step a reference reads clears that reference", () => {
  const next = removeStep(rule(ocr("first"), ocr("second"), ocr("third"), generate("second.text")), 1)

  assert.deepStrictEqual(next, rule(ocr("first"), ocr("third"), generate("")))
})

it("removing a step drops mappings that read it and keeps event mappings", () => {
  const steps = [ocr("first"), ocr("second"), ocr("third")]
  const next = removeStep(rule(...steps, operation({ body: "third.text", title: "event.title" })), 2)

  assert.deepStrictEqual(next, rule(ocr("first"), ocr("second"), operation({ title: "event.title" })))
})

it("a new step gets an id no other step uses", () => {
  assert.strictEqual(nextStepId([ocr("step_2"), ocr("step_3")]), "step_4")
  assert.strictEqual(nextStepId([ocr("step_3"), ocr("other")]), "step_4")
  assert.strictEqual(nextStepId([]), "step_1")
})

it("a catalog choice names the app, the event or operation and its version", () => {
  assert.strictEqual(catalogOptionId("tide", "entry.created", 2), "tide/entry.created@2")
})
