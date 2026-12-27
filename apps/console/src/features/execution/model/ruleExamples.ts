/**
 * Ready automations for the empty page, made only from what the installed apps can do.
 * @stability unstable
 * @since 0.0.1
 */
import type { Rule } from "@envoyos/protocol/Automation"

import { actionOf, readableFields, ruleActions, type RuleApps, ruleTriggers, type Trigger } from "./ruleCatalog.ts"
import { newRule, setAction, stepProblem } from "./ruleDraft.ts"

const examples = 3

const runs = (apps: RuleApps, rule: typeof Rule.Type, trigger: Trigger) => {
  const actions = ruleActions(apps, trigger)
  const fields = readableFields(apps, trigger, rule.steps)

  return rule.steps.every((step, index) => !stepProblem(rule, index, actionOf(actions, step), fields[index]!))
}

// Send what one app reports to another, reading a file's text first when the trigger's app may.
function handover(apps: RuleApps, trigger: Trigger): typeof Rule.Type | undefined {
  const actions = ruleActions(apps, trigger)
  const read = actions.find((action) => action.id === "ocr")
  const base = { ...newRule(trigger), steps: [] }

  for (const action of actions) {
    const { app } = action
    if (!app || app.id === trigger.app.id || action.marks.includes("Asks you each time")) continue

    const direct = setAction(apps, base, trigger, action, 0)
    if (runs(apps, direct, trigger)) return direct
    if (!read) continue

    const text = setAction(apps, base, trigger, read, 0)
    const rule = setAction(apps, text, trigger, action, text.steps.length)
    if (runs(apps, rule, trigger)) return rule
  }

  return undefined
}

/**
 * Up to three automations that can be saved as they are: what one app can hand to another first, then a notification
 * for each event.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function ruleExamples(apps: RuleApps): ReadonlyArray<typeof Rule.Type> {
  const triggers = ruleTriggers(apps)
  const newest = triggers.filter((trigger, index) =>
    triggers.findIndex((other) => other.app.id === trigger.app.id && other.name === trigger.name) === index
  )

  return [...newest.flatMap((trigger) => handover(apps, trigger) ?? []), ...newest.map(newRule)].slice(0, examples)
}
