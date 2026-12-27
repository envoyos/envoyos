/**
 * What an automation can react to and do, read from the installed apps, in the words the editor and the list share.
 * @stability unstable
 * @since 0.0.1
 */
import type { Inventory, Rule, Step } from "@envoyos/protocol/Automation"

import { humanize } from "../../../lib/humanize.ts"
import { operationMarks } from "./ruleReview.ts"
import { catalogOptionId, stepReference } from "./ruleSteps.ts"

/**
 * The installed apps a rule may name.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type RuleApps = typeof Inventory.Type["apps"]

type App = RuleApps[number]

/**
 * One event of one app. An event with several versions has one trigger for each.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Trigger = App["events"][number] & { readonly app: App }

/**
 * One thing a step can do. `step` is the step the choice adds, before it has an id or inputs.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface RuleAction {
  readonly id: string
  readonly title: string
  /** The app that does the work. The system's own steps have none. */
  readonly app: App | undefined
  readonly marks: ReadonlyArray<string>
  readonly step: typeof Step.Type
  /** The JSON Schema of the inputs, for a step that maps event fields to them. */
  readonly input: Readonly<Record<string, unknown>> | undefined
}

/**
 * Every event the installed apps publish, the newest version of each first.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const ruleTriggers = (apps: RuleApps): ReadonlyArray<Trigger> =>
  apps.flatMap((app) =>
    app.events.map((event) => ({ ...event, app })).sort((a, b) =>
      a.name === b.name ? b.version - a.version : app.events.findIndex((event) => event.name === a.name) -
        app.events.findIndex((event) => event.name === b.name)
    )
  )

/**
 * The event a rule reacts to, or `undefined` when its app no longer publishes it.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const triggerOf = (apps: RuleApps, rule: Pick<typeof Rule.Type, "source" | "topic" | "version">) =>
  ruleTriggers(apps).find((trigger) =>
    trigger.app.id === rule.source && trigger.name === rule.topic && trigger.version === rule.version
  )

const system = (id: string, title: string, step: typeof Step.Type): RuleAction => ({
  id,
  title,
  app: undefined,
  marks: [],
  step,
  input: undefined
})

/**
 * Everything a rule with this trigger can do, the owner's own steps first. File steps, models and connected accounts
 * belong to the app that published the event.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export function ruleActions(apps: RuleApps, trigger: Trigger | undefined): ReadonlyArray<RuleAction> {
  const own = [
    system("notify", "Notify me", { _tag: "notify", id: "", title: "" }),
    system("approval", "Ask me first", { _tag: "approval", id: "", minutes: 30 }),
    system("wait", "Wait", { _tag: "wait", id: "", seconds: 60 })
  ]

  const operations = apps.flatMap((app) =>
    app.operations.map((operation): RuleAction => {
      const several = app.operations.filter((other) => other.name === operation.name).length > 1

      return {
        id: catalogOptionId(app.id, operation.name, operation.version),
        title: several ? operation.title + ", version " + operation.version : operation.title,
        app,
        marks: operationMarks(operation),
        step: {
          _tag: "operation",
          id: "",
          app: app.id,
          operation: operation.name,
          version: operation.version,
          mapping: {}
        },
        input: operation.input
      }
    })
  )

  if (!trigger) return [...own, ...operations]

  const { app } = trigger
  const collection = app.collections[0]
  const files = trigger.name === "storage.object.created" && app.grants.includes("storage.processing.run") && collection
    ? [
      system("scan", "Scan file", { _tag: "scan", id: "", collection, consent: false }),
      system("ocr", "Extract text", { _tag: "ocr", id: "", collection, consent: false })
    ]
    : []

  const models = app.roles.map((role) =>
    system("model." + role, "Write with AI, " + humanize(role).toLowerCase(), {
      _tag: "generate",
      id: "",
      role,
      privacy: "private",
      field: ""
    })
  )

  const connections = app.connections.map((connection): RuleAction => ({
    id: connection.binding + "." + connection.operation,
    title: humanize(connection.operation),
    app,
    marks: [],
    step: {
      _tag: "connection",
      id: "",
      binding: connection.binding,
      revision: connection.revision,
      operation: connection.operation,
      mapping: {}
    },
    input: connection.input
  }))

  return [...own, ...files, ...models, ...operations, ...connections]
}

const actionId = (step: typeof Step.Type) => {
  if (step._tag === "operation") return catalogOptionId(step.app, step.operation, step.version)
  if (step._tag === "connection") return step.binding + "." + step.operation

  return step._tag === "generate" ? "model." + step.role : step._tag
}

/**
 * The action a step runs, or `undefined` when its app no longer offers it.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const actionOf = (actions: ReadonlyArray<RuleAction>, step: typeof Step.Type) =>
  actions.find((action) => action.id === actionId(step))

/**
 * An action with the app that does it: "Create entry in Journal". The system's own actions stay as they are.
 * @stability unstable
 * @category presentation
 * @since 0.0.1
 */
export const actionName = (action: RuleAction) => action.title + (action.app ? " in " + action.app.name : "")

/**
 * An event as part of a sentence: "a file is added". A name that does not end in what happened stays a name.
 *
 * ```ts
 * import { eventPhrase } from "./features/execution/model/ruleCatalog.ts"
 *
 * eventPhrase("journal.entry.created") // "an entry is created"
 * ```
 * @stability unstable
 * @category presentation
 * @since 0.0.1
 */
export function eventPhrase(topic: string) {
  const words = humanize(topic).split(" ")
  const last = words.at(-1)!
  if (words.length < 2 || !/(?:ed|en|sent|paid)$/.test(last)) return humanize(topic) + " happens"

  const subject = words.slice(0, -1).join(" ")
  const noun = /^[A-Z]{2}/.test(subject) ? subject : subject.charAt(0).toLowerCase() + subject.slice(1)

  return (/^[aeiou]/i.test(noun) ? "an " : "a ") + noun + " is " + last
}

/**
 * The output fields each step can read: the event's own, then what the steps before it produce. The entry at the end
 * is what a new step would read.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export function readableFields(apps: RuleApps, trigger: Trigger | undefined, steps: ReadonlyArray<typeof Step.Type>) {
  const event = ["id", "revision", ...trigger?.fields.map((field) => "event." + field) ?? []]
  const readable: Array<ReadonlyArray<string>> = [event]

  for (const step of steps) {
    const output = step._tag === "operation"
      ? apps.find((app) => app.id === step.app)?.operations.find((operation) =>
        operation.name === step.operation && operation.version === step.version
      )?.output.properties
      : undefined
    const produced = step._tag === "ocr" || step._tag === "generate"
      ? ["text"]
      : output && typeof output === "object"
      ? Object.keys(output)
      : []

    readable.push([...readable.at(-1)!, ...produced.map((field) => step.id + "." + field)])
  }

  return readable
}

/**
 * A field in words: "File name" for the event's `name`, "Text from step 2" for a step's output.
 * @stability unstable
 * @category presentation
 * @since 0.0.1
 */
export function fieldName(field: string, trigger: Trigger | undefined, steps: ReadonlyArray<typeof Step.Type>) {
  const reference = stepReference(field)
  if (reference) {
    const position = steps.findIndex((step) => step.id === reference.step)

    return humanize(reference.field) + (position < 0 ? " from a removed step" : " from step " + (position + 1))
  }

  const own = field === "revision" ? "version" : field.replace(/^event\./, "")

  return humanize((trigger?.resource ?? "event") + "_" + own.replace(/([a-z])([A-Z])/g, "$1_$2"))
}

const inSentence = (action: RuleAction | undefined) => {
  if (!action) return "do something that is no longer available"
  const name = actionName(action)

  return name.charAt(0).toLowerCase() + name.slice(1)
}

/**
 * A whole rule as one sentence: "When a file is added in Drive, scan file, then notify me."
 * @stability unstable
 * @category presentation
 * @since 0.0.1
 */
export function ruleSentence(apps: RuleApps, rule: typeof Rule.Type) {
  const trigger = triggerOf(apps, rule)
  const actions = ruleActions(apps, trigger)
  const steps = rule.steps.map((step) => inSentence(actionOf(actions, step)))
  const condition = rule.filter
    ? " and the " + fieldName(rule.filter.field, trigger, rule.steps).toLowerCase() + " is " + rule.filter.equals
    : ""
  const app = apps.find((each) => each.id === rule.source)?.name ?? "a removed app"
  const done = steps.length < 2 ? steps.join("") : steps.slice(0, -1).join(", ") + ", then " + steps.at(-1)

  return "When " + eventPhrase(rule.topic) + " in " + app + condition + ", " + done + "."
}

/**
 * The name a rule gets when the owner gives none: what it does last and when, such as "Notify me when a file is added
 * in Drive".
 * @stability unstable
 * @category presentation
 * @since 0.0.1
 */
export function suggestedName(apps: RuleApps, rule: typeof Rule.Type) {
  const trigger = triggerOf(apps, rule)
  // Waiting and asking lead to a step, so the name takes the last step that does something.
  const last = rule.steps.findLast((step) => step._tag !== "wait" && step._tag !== "approval") ?? rule.steps.at(-1)
  const action = last && actionOf(ruleActions(apps, trigger), last)
  if (!trigger) return ""

  return ((action ? actionName(action) : "Do something") + " when " + eventPhrase(trigger.name) + " in " +
    trigger.app.name).slice(0, 128)
}
