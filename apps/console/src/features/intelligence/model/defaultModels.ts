/**
 * The two models the owner chooses first: a smart one and a fast one. Each is a profile with a fixed name that serves
 * every app task of its kind, now and in apps installed later, until the owner gives a task another model.
 * @stability unstable
 * @since 0.0.1
 */
import type { Profile } from "@envoyos/protocol/ai/Profiles"

/**
 * The names of the two default profiles.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type DefaultModel = "smart" | "fast"

/**
 * What the owner reads about each default model.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const defaultModels: ReadonlyArray<{
  readonly name: DefaultModel
  readonly title: string
  readonly hint: string
}> = [
  { name: "smart", title: "Smart", hint: "For writing, reasoning and agents" },
  { name: "fast", title: "Fast", hint: "For sorting, tagging and short answers" }
]

/**
 * The name the owner sees for a profile.
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export function modelTitle(name: string) {
  return defaultModels.find((item) => item.name === name)?.title ?? name
}

/**
 * A free profile name for a model: the last part of its ID, numbered when another profile has it.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function suggestedName(model: string, profiles: ReadonlyArray<typeof Profile.Type>) {
  const base = (model.split("/").at(-1) ?? "").replace(/^[^A-Za-z0-9]+/, "").replace(/[^A-Za-z0-9_.:-]/g, "-")
    .slice(0, 120)
  const taken = new Set(profiles.map((profile) => profile.name))

  let name = base
  for (let next = 2; taken.has(name); next++) name = base + "-" + next

  return name
}

/**
 * Lists the default models first, in their own order, and keeps the order of the rest.
 * @stability unstable
 * @category combinators
 * @since 0.0.1
 */
export function modelListOrder(left: { readonly name: string }, right: { readonly name: string }) {
  const rank = ({ name }: { readonly name: string }) => {
    const at = defaultModels.findIndex((item) => item.name === name)
    return at < 0 ? defaultModels.length : at
  }

  return rank(left) - rank(right)
}
