/**
 * Identity and repository discovery for GitHub personal access tokens.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, Schema } from "effect"

import { IntegrationsConfig } from "../../IntegrationsConfig.ts"
import { type Credential, type Operation, ProviderError } from "../Contract.ts"
import { send } from "../Transport.ts"
import { number, origin } from "./Adapter.ts"
import { automation } from "./Automation.ts"
import { code } from "./Code.ts"
import { collaboration } from "./Collaboration.ts"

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
 * Repository IDs stay distinct even when two organizations use the same repository name.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const kinds = ["repository"] as const

/**
 * Reviewed GitHub REST operations.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const operations: ReadonlyArray<Operation> = [...code, ...collaboration, ...automation]

/**
 * Resolve the signed-in user by integer ID. A renamed login changes only the label.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const identify = Effect.fn("GitHub.identify")(function*(credential: Credential) {
  const user = yield* send("github", credential, origin, { path: "/user" })

  if (!Schema.is(number)(user.id) || typeof user.login !== "string") {
    return yield* new ProviderError({ reason: "Rejected" })
  }

  return { subject: String(user.id), label: user.login }
})

const repositories = Schema.Array(Schema.Struct({ id: number, full_name: Schema.NonEmptyString }))

/**
 * Enumerate repositories visible to the token one page at a time.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const discover = Effect.fn("GitHub.discover")(function*(credential: Credential, kind: string, cursor = "1") {
  if (kind !== "repository" || !/^[1-9]\d{0,8}$/.test(cursor)) return yield* new ProviderError({ reason: "Invalid" })

  const response = yield* send("github", credential, origin, {
    path: credential.oauth
      ? "/user/installations/" +
        (yield* IntegrationsConfig.useSync((config) => config.githubInstallationId ?? "").pipe(
          Effect.filterOrFail((id) => /^[1-9]\d*$/.test(id), () => new ProviderError({ reason: "Invalid" }))
        )) + "/repositories"
      : "/user/repos",
    query: { page: cursor, per_page: 100, sort: "full_name", direction: "asc" }
  })

  const items = credential.oauth ? response.repositories : response.items
  if (!Schema.is(repositories)(items)) return yield* new ProviderError({ reason: "Rejected" })

  const targets = items.map(({ id, full_name }) => ({ id: String(id), label: full_name, kind }))

  return { targets, next: targets.length === 100 ? String(Number(cursor) + 1) : null }
})

/**
 * Rejects malformed repository identifiers before request construction.
 *
 * @stability unstable
 * @category guards
 * @since 0.0.1
 */
export const validTarget = (target: string) => /^[1-9]\d*$/.test(target) && Schema.is(number)(Number(target))
