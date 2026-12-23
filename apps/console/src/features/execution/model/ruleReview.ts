/**
 * What an automation rule's steps do before it saves: which steps change data, which ask the owner, and what a dry
 * run checked.
 * @stability unstable
 * @since 0.0.1
 */
import type { AutomationPreview, Inventory, Rule, Step } from "@envoyos/protocol/Automation"
import type { Format } from "@envoyos/ui/format"

type Operation = typeof Inventory.Type["apps"][number]["operations"][number]

/**
 * The marks an operation shows in the step header and the add-step menu. `approval: "always"` asks the owner on every
 * run, even without an approval step.
 * @stability unstable
 * @category presentation
 * @since 0.0.1
 */
export function operationMarks(operation: Pick<Operation, "risk" | "approval">): ReadonlyArray<string> {
  return [
    ...operation.approval === "always" ? ["Asks you each time"] : [],
    ...operation.risk === "write" ? ["Changes data"] : []
  ]
}

const count = (value: number, one: string, many: string) => value + " " + (value === 1 ? one : many)

const joined = (names: ReadonlyArray<string>) =>
  names.length < 2 ? names.join("") : names.slice(0, -1).join(", ") + " and " + names.at(-1)

/**
 * The sentences a dry run's result reads as: the apps the rule pins, the steps that ask the owner or change data, and
 * the AI cost ceiling. `find` resolves an operation step to its catalogue entry, and `name` a manifest id to an app
 * name.
 * @stability unstable
 * @category presentation
 * @since 0.0.1
 */
export function previewSummary(
  preview: typeof AutomationPreview.Type,
  rule: typeof Rule.Type,
  find: (step: Extract<typeof Step.Type, { _tag: "operation" }>) => Operation | undefined,
  name: (app: string) => string,
  format: Pick<Format, "money">
): ReadonlyArray<string> {
  const operations = rule.steps.flatMap((step) => step._tag === "operation" ? [find(step)] : [])
  const asks = rule.steps.filter((step) => step._tag === "approval").length +
    operations.filter((operation) => operation?.approval === "always").length
  const writes = operations.filter((operation) => operation?.risk === "write").length

  return [
    "Checked " + count(preview.steps.length, "step", "steps") + ". Nothing ran.",
    ...preview.recipients.length ? ["Pins the current release of " + joined(preview.recipients.map(name)) + "."] : [],
    ...asks ? [count(asks, "step asks", "steps ask") + " you before it runs."] : [],
    ...writes ? [count(writes, "step changes", "steps change") + " data in an app."] : [],
    ...preview.maxCost > 0 ? ["AI spend stops at " + format.money(preview.maxCost) + " per run."] : []
  ]
}
