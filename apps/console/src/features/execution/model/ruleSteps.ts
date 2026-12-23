/**
 * Rules for editing automation steps. A step reads an earlier step's output as `<step id>.<field>`.
 * @stability unstable
 * @since 0.0.1
 */
import type { Rule, Step } from "@envoyos/protocol/Automation"

/**
 * The step and output field a reference names, or `undefined` for an event field such as `event.title`.
 * @stability unstable
 * @category rules
 * @since 0.0.1
 */
export function stepReference(field: string): { readonly step: string; readonly field: string } | undefined {
  const reference = /^([a-z][a-z0-9_]{0,31})\.(.+)$/.exec(field)
  if (!reference || reference[1] === "event") return undefined

  return { step: reference[1]!, field: reference[2]! }
}

/**
 * A step id no step of `steps` uses, for a step the owner adds.
 * @stability unstable
 * @category rules
 * @since 0.0.1
 */
export function nextStepId(steps: ReadonlyArray<typeof Step.Type>): string {
  const used = new Set(steps.map((step) => step.id))
  let index = steps.length + 1
  while (used.has("step_" + index)) index++

  return "step_" + index
}

// Returns the field, or `undefined` when it read the removed step. The filter only names event fields, so only
// prompt fields and mappings can name a step output.
function keep(field: string, removed: string): string | undefined {
  return stepReference(field)?.step === removed ? undefined : field
}

function rewrite(step: typeof Step.Type, removed: string): typeof Step.Type {
  if (step._tag === "generate") return { ...step, field: keep(step.field, removed) ?? "" }
  if (step._tag !== "operation" && step._tag !== "connection") return step

  const mapping: Record<string, string> = {}

  for (const [key, field] of Object.entries(step.mapping)) {
    const next = keep(field, removed)
    if (next !== undefined) mapping[key] = next
  }

  return { ...step, mapping }
}

/**
 * Removes the step at `index`. References name steps by id, so references to other steps stay as they are.
 * References to the removed step are cleared: a prompt field becomes empty and a mapping key is dropped, so the rule
 * fails validation until the owner chooses again.
 *
 * @stability unstable
 * @category rules
 * @since 0.0.1
 */
export function removeStep(rule: typeof Rule.Type, index: number): typeof Rule.Type {
  const removed = rule.steps[index]
  if (!removed) return rule

  const steps = rule.steps.filter((_, position) => position !== index).map((step) => rewrite(step, removed.id))

  return { ...rule, steps }
}

/**
 * Identifies a trigger or operation choice by its app, name and version, so two versions of one event stay distinct.
 * @stability unstable
 * @category rules
 * @since 0.0.1
 */
export function catalogOptionId(app: string, name: string, version: number): string {
  return app + "/" + name + "@" + version
}
