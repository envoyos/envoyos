/**
 * What the owner chooses while reviewing an install: the optional permissions, the other apps it may use and the apps
 * that may use it. The host signs a plan with these choices in it, so a changed choice needs a new plan.
 * @stability unstable
 * @since 0.0.1
 */
import type { Request, Review } from "@envoyos/protocol/Agent"

type Plan = typeof Review.Type
type Use = Plan["uses"][number]

/**
 * The owner's choices on one plan. Uses are named by `useKey`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface InstallChoices {
  readonly grants: ReadonlyArray<string>
  readonly uses: ReadonlyArray<string>
  readonly modes: Readonly<Record<string, Use["mode"]>>
  readonly confirm: ReadonlyArray<string>
}

/**
 * A name for one use of another app. A plan holds each use once.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const useKey = (use: Use) => [use.provider, use.kind, use.name, use.version].join(" ")

/**
 * The choices a review starts with. A new app starts with every optional permission on, as a one-step install does. An
 * update keeps what the owner chose before, so a new permission starts off.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const installChoices = (plan: Plan): InstallChoices => ({
  grants: plan.update || plan.reinstall ? plan.optional.filter((name) => plan.grants.includes(name)) : plan.optional,
  uses: plan.uses.filter((use) => use.selected).map(useKey),
  modes: Object.fromEntries(plan.uses.map((use) => [useKey(use), use.mode])),
  confirm: plan.confirm
})

/**
 * Whether `plan` already holds `choices`, so the host can apply it as it is.
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const holdsChoices = (plan: Plan, choices: InstallChoices) =>
  plan.optional.every((name) => choices.grants.includes(name) === plan.grants.includes(name)) &&
  plan.uses.every((use) =>
    choices.uses.includes(useKey(use)) === use.selected && choices.modes[useKey(use)] === use.mode
  ) &&
  plan.requests.every((request) => choices.confirm.includes(request.id) === plan.confirm.includes(request.id))

/**
 * The request for a plan of the same release that holds `choices`.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const choiceRequest = (plan: Plan, choices: InstallChoices): typeof Request.Type => ({
  action: "review",
  source: "review:" + plan.approval,
  grants: choices.grants,
  links: plan.uses.filter((use) => choices.uses.includes(useKey(use))).map((use) => ({
    provider: use.provider,
    kind: use.kind,
    name: use.name,
    version: use.version,
    mode: choices.modes[useKey(use)] ?? use.mode
  })),
  confirm: choices.confirm,
  label: new URL(plan.origin).hostname.split(".")[0] ?? plan.slug
})
