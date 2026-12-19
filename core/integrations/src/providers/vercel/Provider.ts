/**
 * Vercel user identity and project discovery across team memberships.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, Schema } from "effect"

import { type Credential, type Operation, ProviderError } from "../Contract.ts"
import { send } from "../Transport.ts"
import { origin, timestamp } from "./Adapter.ts"
import { deployments } from "./Deployments.ts"
import { domains } from "./Domains.ts"

export { origin } from "./Adapter.ts"

/**
 * A reconnect must return the same provider account.
 *
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const identity = "account"

/**
 * Each project includes its immutable team when Vercel returns one.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const kinds = ["vercelProject"] as const

/**
 * Reviewed project operations.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const operations: ReadonlyArray<Operation> = [...deployments, ...domains]

/**
 * Resolve a Vercel user ID independently of the token's default team.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const identify = Effect.fn("Vercel.identify")(function*(credential: Credential) {
  const { user } = yield* send("vercel", credential, origin, { path: "/v2/user" })

  if (!Schema.is(Schema.JsonObject)(user) || typeof user.id !== "string" || !user.id) {
    return yield* new ProviderError({ reason: "Rejected" })
  }

  return { subject: user.id, label: typeof user.username === "string" ? user.username : user.id }
})

const teamId = Schema.String.check(Schema.isPattern(/^team_[A-Za-z0-9]+$/))

const projectId = Schema.String.check(Schema.isPattern(/^prj_[A-Za-z0-9]+$/))

const projects = Schema.Array(Schema.Struct({
  id: projectId,
  accountId: Schema.NonEmptyString,
  name: Schema.NonEmptyString
}))

const teams = Schema.Array(Schema.Struct({ id: teamId, slug: Schema.NonEmptyString }))

/**
 * Walk one team at a time and retain the project continuation within that team, then list personal projects.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const discover = Effect.fn("Vercel.discover")(function*(credential: Credential, kind: string, cursor = "0:") {
  if (kind !== "vercelProject" || !/^(?:\d{1,15}|personal):[a-zA-Z0-9=_-]{0,1900}$/.test(cursor)) {
    return yield* new ProviderError({ reason: "Invalid" })
  }

  const [until, from] = cursor.split(":")
  const personal = until === "personal"
  const membership = personal ? { teams: [], pagination: {} } : yield* send("vercel", credential, origin, {
    path: "/v2/teams",
    query: { limit: 1, until: until === "0" ? undefined : until }
  })

  if (!Schema.is(teams)(membership.teams) || !Schema.is(Schema.JsonObject)(membership.pagination)) {
    return yield* new ProviderError({ reason: "Rejected" })
  }

  const [team] = membership.teams
  const nextTeam = membership.pagination.next

  if (nextTeam != null && !Schema.is(timestamp)(nextTeam)) return yield* new ProviderError({ reason: "Rejected" })

  const response = yield* send("vercel", credential, origin, {
    path: "/v10/projects",
    query: { teamId: team?.id, limit: 50, from: from || undefined }
  })

  if (!Schema.is(projects)(response.projects) || !Schema.is(Schema.JsonObject)(response.pagination)) {
    return yield* new ProviderError({ reason: "Rejected" })
  }

  const continuation = response.pagination.next

  if (
    continuation != null && !Schema.is(timestamp)(continuation) &&
    (typeof continuation !== "string" || !/^[a-zA-Z0-9=_-]{1,1900}$/.test(continuation))
  ) return yield* new ProviderError({ reason: "Rejected" })

  const targets: Array<{ id: string; kind: string; label: string }> = []

  for (const project of response.projects) {
    if (team && project.accountId !== team.id) return yield* new ProviderError({ reason: "Rejected" })

    const scoped = Schema.is(teamId)(project.accountId)

    // The team stages already listed team projects that the personal scope may repeat.
    if (personal && scoped) continue

    targets.push({
      id: (scoped ? project.accountId + "~" : "") + project.id,
      kind,
      label: team ? team.slug + "/" + project.name : project.name
    })
  }

  // After the last team, one personal stage lists projects owned by the user.
  const next = continuation
    ? until + ":" + String(continuation)
    : nextTeam
    ? String(nextTeam) + ":"
    : team
    ? "personal:"
    : null

  return { targets, next }
})

/**
 * Rejects malformed project or team identifiers before request construction.
 *
 * @stability unstable
 * @category guards
 * @since 0.0.1
 */
export function validTarget(target: string) {
  const parts = target.split("~")

  if (parts.length === 1) return Schema.is(projectId)(parts[0])

  return parts.length === 2 && Schema.is(teamId)(parts[0]) && Schema.is(projectId)(parts[1])
}
