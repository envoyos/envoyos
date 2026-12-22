/**
 * Rules for editing automation steps. A step reads an earlier step's output as `<index>.<field>`.
 * @stability unstable
 * @since 0.0.1
 */
import type { Rule, Step } from "@envoyos/protocol/Automation"

// Returns the field as it reads after the removal, or `undefined` when it read the removed step. The filter only
// names event fields, so only prompt fields and mappings can name a step output.
function shift(field: string, removed: number): string | undefined {
  const reference = /^(\d+)\.(.+)$/.exec(field)
  if (!reference) return field

  const index = Number(reference[1])
  if (index === removed) return undefined

  return index > removed ? index - 1 + "." + reference[2] : field
}

function rewrite(step: typeof Step.Type, removed: number): typeof Step.Type {
  if (step._tag === "generate") return { ...step, field: shift(step.field, removed) ?? "" }
  if (step._tag !== "operation" && step._tag !== "connection") return step

  const mapping: Record<string, string> = {}

  for (const [key, field] of Object.entries(step.mapping)) {
    const next = shift(field, removed)
    if (next !== undefined) mapping[key] = next
  }

  return { ...step, mapping }
}

/**
 * Removes the step at `index` and keeps every later reference on the step it named.
 *
 * References to a later step move down by one. References to the removed step are cleared: a prompt field becomes
 * empty and a mapping key is dropped, so the rule fails validation until the owner chooses again.
 *
 * @stability unstable
 * @category rules
 * @since 0.0.1
 */
export function removeStep(rule: typeof Rule.Type, index: number): typeof Rule.Type {
  const steps = rule.steps.filter((_, position) => position !== index).map((step) => rewrite(step, index))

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
