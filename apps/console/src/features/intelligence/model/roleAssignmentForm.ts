/**
 * The role row's values and the rules that turn them into an assignment.
 * @stability unstable
 * @since 0.0.1
 */
import { assignment, type profile } from "@envoyos/protocol/ai/Profiles"
import { Option, Schema, SchemaGetter } from "effect"

/**
 * What one role row holds: the role name, its profile and fallback, and the two processing permissions.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const RoleAssignmentValues = Schema.Struct({
  role: Schema.String,
  profile: Schema.String,
  fallback: Schema.String,
  external: Schema.Boolean,
  cross: Schema.Boolean
})

/**
 * What the row cannot choose: the app, the profile assigned now, the profiles on offer and, for a new role, the
 * roles that already exist.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface RoleAssignmentContext {
  readonly app: string
  readonly previous: string | undefined
  readonly profiles: ReadonlyArray<typeof profile.Type>
  /** The enabled profiles that can serve a role. */
  readonly options: (role: string) => ReadonlyArray<string>
  readonly taken: ReadonlySet<string> | undefined
}

const roleName = Schema.decodeUnknownOption(assignment.fields.role)

/**
 * Which permissions the chosen profiles need: a remote provider needs external processing, and a fallback on
 * another provider needs cross-provider fallback.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function roleNeeds(profiles: ReadonlyArray<typeof profile.Type>, name: string, fallback: string) {
  const primary = profiles.find((item) => item.name === name)
  const alternate = profiles.find((item) => item.name === fallback)

  return {
    primary,
    alternate,
    remote: !!primary && (primary.provider !== "ollama" || !!alternate && alternate.provider !== "ollama"),
    crosses: !!primary && !!alternate && alternate.provider !== primary.provider
  }
}

/**
 * Decode a role row to the `assignment` the API takes. An empty profile revokes the role.
 *
 * ```ts
 * import { Schema } from "effect"
 * import { roleAssignmentForm } from "./features/intelligence/model/roleAssignmentForm.ts"
 *
 * const form = roleAssignmentForm({ app: "tide", previous: "fast", profiles: [], options: () => [], taken: undefined })
 * Schema.decodeSync(form)({ role: "drafting", profile: "", fallback: "", external: false, cross: false })
 * // { app: "tide", role: "drafting", previous: "fast", profile: null }
 * ```
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const roleAssignmentForm = ({ app, previous, profiles, options, taken }: RoleAssignmentContext) =>
  RoleAssignmentValues.check(
    Schema.makeFilter(({ role }) =>
      Option.isSome(roleName(role)) || { path: ["role"], issue: "Use a short role name without spaces." }
    ),
    Schema.makeFilter(({ role }) =>
      !taken?.has(role) || { path: ["role"], issue: "Role already assigned or declared." }
    ),
    Schema.makeFilter(({ role, profile, fallback }) =>
      (!profile || options(role).includes(profile)) && (!fallback || options(role).includes(fallback)) ||
      { path: ["profile"], issue: "Choose a compatible, enabled profile." }
    ),
    Schema.makeFilter(({ profile, fallback, external }) =>
      !roleNeeds(profiles, profile, fallback).remote || external ||
      { path: ["external"], issue: "Allow external processing to use this provider." }
    ),
    Schema.makeFilter(({ profile, fallback, cross }) =>
      !roleNeeds(profiles, profile, fallback).crosses || cross ||
      { path: ["cross"], issue: "Allow fallback to a different provider." }
    )
  ).pipe(
    Schema.decodeTo(assignment, {
      decode: SchemaGetter.transform(({ role, profile, fallback, external, cross }) => ({
        app,
        role,
        previous: previous ?? null,
        profile: profile || null,
        ...(profile && fallback && { fallback }),
        ...(external && { allowExternal: true }),
        ...(cross && { allowCrossProvider: true })
      })),
      encode: SchemaGetter.transform((row) => ({
        role: row.role,
        profile: row.profile ?? "",
        fallback: row.fallback ?? "",
        external: !!row.allowExternal,
        cross: !!row.allowCrossProvider
      }))
    })
  )
