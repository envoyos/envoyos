/**
 * Editing an automation rule: a new rule, another event, another action, and what still needs an answer. Each edit
 * returns a new rule and fills in what it can, so the owner is asked only for what the apps cannot tell.
 * @stability unstable
 * @since 0.0.1
 */
import { Rule, type Step } from "@envoyos/protocol/Automation"
import { Schema } from "effect"

import {
  actionOf,
  eventPhrase,
  readableFields,
  type RuleAction,
  ruleActions,
  type RuleApps,
  type Trigger,
  triggerOf
} from "./ruleCatalog.ts"
import { nextStepId } from "./ruleSteps.ts"

type Draft = typeof Rule.Type
type AnyStep = typeof Step.Type

// Ten cents, in microdollars. The server refuses a rule that writes with AI and names no limit.
const defaultCost = 100_000

// An app that wants a title usually means the name, and content usually means the text a step before it read.
const alike: Readonly<Record<string, ReadonlyArray<string>>> = {
  title: ["name", "subject"],
  name: ["title"],
  content: ["text", "body"],
  body: ["text", "content"],
  text: ["content", "body"]
}

const required = (input: RuleAction["input"]): ReadonlyArray<string> =>
  Array.isArray(input?.required) ? input.required.filter((key) => typeof key === "string") : []

/**
 * The inputs an action takes, those it cannot run without first.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export function actionInputs(input: RuleAction["input"]) {
  const needed = required(input)
  const all = input?.properties && typeof input.properties === "object" ? Object.keys(input.properties) : []

  return Array.from(new Set([...needed, ...all])).map((key) => ({ key, required: needed.includes(key) }))
}

// The nearest step wins, so text a model wrote is used before the text it read.
function matching(key: string, fields: ReadonlyArray<string>) {
  const names = [key, ...alike[key.toLowerCase()] ?? []].map((name) => name.toLowerCase())
  const last = (field: string) => field.slice(field.lastIndexOf(".") + 1).toLowerCase()

  for (const name of names) {
    const found = fields.findLast((field) => field.includes(".") && last(field) === name)
    if (found) return found
  }

  return undefined
}

// Fill the inputs an action needs from fields with the same meaning, and drop choices that can no longer be read.
function fill(step: AnyStep, action: RuleAction | undefined, fields: ReadonlyArray<string>, trigger: Trigger): AnyStep {
  if (step._tag === "notify") {
    return step.title ? step : { ...step, title: noticeOf(trigger) }
  }
  if (step._tag === "generate") {
    return fields.includes(step.field) ? step : { ...step, field: matching("text", fields) ?? fields[2] ?? "id" }
  }
  if (step._tag !== "operation" && step._tag !== "connection") return step

  const mapping = Object.fromEntries(Object.entries(step.mapping).filter(([, field]) => fields.includes(field)))
  for (const key of required(action?.input)) {
    const field = mapping[key] ?? matching(key, fields)
    if (field) mapping[key] = field
  }

  return { ...step, mapping }
}

const noticeOf = (trigger: Trigger) => {
  const phrase = eventPhrase(trigger.name)

  return (phrase.charAt(0).toUpperCase() + phrase.slice(1) + " in " + trigger.app.name).slice(0, 128)
}

// A rule that writes with AI needs a limit, and any other rule spends nothing.
const priced = (rule: Draft): Draft => {
  const writes = rule.steps.some((step) => step._tag === "generate")

  return { ...rule, maxCost: writes ? rule.maxCost || defaultCost : 0 }
}

/**
 * A rule that notifies the owner of this event. It can be saved as it is.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const newRule = (trigger: Trigger): Draft => ({
  name: "",
  source: trigger.app.id,
  topic: trigger.name,
  version: trigger.version,
  daily: 25,
  maxCost: 0,
  steps: [{ _tag: "notify", id: nextStepId([]), title: noticeOf(trigger) }]
})

/**
 * The rule reacting to another event. Steps that only its old app could run are removed and counted, so the editor can
 * ask first. Every other step stays, with inputs the new event has no field for cleared.
 * @stability unstable
 * @category rules
 * @since 0.0.1
 */
export function changeTrigger(
  apps: RuleApps,
  rule: Draft,
  trigger: Trigger
): { readonly rule: Draft; readonly removed: number } {
  const before = triggerOf(apps, rule)
  const actions = ruleActions(apps, trigger)
  // A step whose app is gone cannot run either way, so it stays for the owner to replace.
  const kept = rule.steps.filter((step) =>
    actionOf(actions, step) !== undefined || actionOf(ruleActions(apps, before), step) === undefined
  )
  const notice = before && noticeOf(before)
  const steps: Array<AnyStep> = []

  for (const step of kept) {
    const fields = readableFields(apps, trigger, steps).at(-1)!
    // A message the owner did not write follows the event.
    const own = step._tag === "notify" && step.title === notice ? { ...step, title: "" } : step
    steps.push(fill(own, actionOf(actions, step), fields, trigger))
  }

  const { filter, ...rest } = rule
  const readable = readableFields(apps, trigger, [])[0]!

  return {
    rule: priced({
      ...rest,
      ...filter && readable.includes(filter.field) && { filter },
      source: trigger.app.id,
      topic: trigger.name,
      version: trigger.version,
      steps
    }),
    removed: rule.steps.length - kept.length
  }
}

/**
 * The rule with `action` as its step at `index`, or added at the end. Its inputs are filled from fields with the same
 * meaning. Text extraction reads a scanned file, so a missing scan is added before it.
 * @stability unstable
 * @category rules
 * @since 0.0.1
 */
export function setAction(apps: RuleApps, rule: Draft, trigger: Trigger, action: RuleAction, index: number): Draft {
  const earlier = rule.steps.slice(0, index)
  const { step } = action
  const scan = step._tag === "ocr" &&
      !earlier.some((each) => each._tag === "scan" && each.collection === step.collection)
    ? [{ _tag: "scan" as const, id: nextStepId(rule.steps), collection: step.collection, consent: false }]
    : []
  const before = [...earlier, ...scan]
  const id = rule.steps[index]?.id ?? nextStepId([...rule.steps, ...scan])
  const next = fill({ ...step, id }, action, readableFields(apps, trigger, before).at(-1)!, trigger)

  return priced({ ...rule, steps: [...before, next, ...rule.steps.slice(index + 1)] })
}

/**
 * The rule without a limit it no longer needs, after a step was changed or removed.
 * @stability unstable
 * @category rules
 * @since 0.0.1
 */
export const withLimits = priced

/**
 * What a step still needs from the owner, or `undefined` when it can run.
 * @stability unstable
 * @category rules
 * @since 0.0.1
 */
export function stepProblem(
  rule: Draft,
  index: number,
  action: RuleAction | undefined,
  fields: ReadonlyArray<string>
): string | undefined {
  const step = rule.steps[index]!
  if (!action) return "This is no longer available. Choose something else."

  switch (step._tag) {
    case "notify":
      return step.title.trim() ? undefined : "Write a message."
    case "generate":
      return fields.includes(step.field) ? undefined : "Choose what to write from."
    case "ocr":
      return rule.steps.slice(0, index).some((each) => each._tag === "scan" && each.collection === step.collection)
        ? undefined
        : "Add Scan file before this step."
    case "operation":
    case "connection": {
      const complete = required(action.input).every((key) => fields.includes(step.mapping[key] ?? ""))

      return complete ? undefined : "Choose a value."
    }
    default:
      return undefined
  }
}

const valid = Schema.is(Schema.toType(Rule))

/**
 * Whether a rule can be sent. Each answer a step still needs is reported by `stepProblem`.
 * @stability unstable
 * @category guards
 * @since 0.0.1
 */
export const isComplete = (rule: Draft): boolean => valid(rule)
