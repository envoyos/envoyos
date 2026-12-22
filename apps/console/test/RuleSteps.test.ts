/** Removing an automation step keeps later references pointing at the same steps. */
import { assert, it } from "@effect/vitest"
import type { Rule, Step } from "@envoyos/protocol/Automation"

import { catalogOptionId, removeStep } from "../src/features/execution/model/ruleSteps.ts"

const ocr: typeof Step.Type = { _tag: "ocr", collection: "documents", consent: false }

const rule = (...steps: ReadonlyArray<typeof Step.Type>): typeof Rule.Type => ({
  name: "Summarize scans",
  source: "6f1e7f1c-5b4e-4d1a-9a54-0b6f0d5e2c11",
  topic: "storage.object.created",
  version: 1,
  filter: { field: "event.mediaType", equals: "application/pdf" },
  daily: 25,
  maxCost: 0,
  steps
})

const generate = (field: string): typeof Step.Type => ({ _tag: "generate", role: "summary", privacy: "private", field })

const operation = (mapping: Record<string, string>): typeof Step.Type => ({
  _tag: "operation",
  app: "0b8f6a0e-2f7c-4f4e-8f43-1d0d6c1b9a20",
  operation: "file_entry",
  version: 1,
  mapping
})

it("removing a step points later references at the same steps", () => {
  const next = removeStep(rule(ocr, ocr, ocr, generate("1.text")), 0)

  assert.deepStrictEqual(next, rule(ocr, ocr, generate("0.text")))
})

it("removing the step a reference reads clears that reference", () => {
  const next = removeStep(rule(ocr, ocr, ocr, generate("1.text")), 1)

  assert.deepStrictEqual(next, rule(ocr, ocr, generate("")))
})

it("removing a step drops mappings that read it and keeps event mappings", () => {
  const next = removeStep(rule(ocr, ocr, ocr, operation({ body: "2.text", title: "event.title" })), 2)

  assert.deepStrictEqual(next, rule(ocr, ocr, operation({ title: "event.title" })))
})

it("a catalog choice names the app, the event or operation and its version", () => {
  assert.strictEqual(catalogOptionId("tide", "entry.created", 2), "tide/entry.created@2")
})
