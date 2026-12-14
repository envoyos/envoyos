/**
 * PostHog account identity, target discovery and pagination.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, Schema } from "effect"

import { type Credential, identifier, ProviderError } from "../Contract.ts"
import { send } from "../Transport.ts"

/**
 * Default US instance for resolving relative pagination links.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const origin = "https://us.posthog.com"

/**
 * Target kinds accepted by this account.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const kinds = ["project"]

const profile = (credential: Credential) => send("posthog", credential, origin, { path: "/api/users/@me/" })

/**
 * Resolves immutable subjects on the authenticated account. Labels never identify a connection.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const identify = Effect.fn("Provider.identify")(
  function*(credential: Credential) {
    const account = yield* profile(credential)
    const subject = account.uuid ?? account.id

    if (typeof subject !== "string" && typeof subject !== "number" || !String(subject).trim()) {
      return yield* new ProviderError({ reason: "Rejected" })
    }

    return { subject: String(subject), label: typeof account.email === "string" ? account.email : String(subject) }
  }
)

/**
 * Keeps the provider cursor only, discarding the URL and all other returned query parameters.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const nextPage = Effect.fnUntraced(
  function*(data: Schema.JsonObject, previous?: string | null) {
    if (
      data.next === undefined && typeof data.count === "number" && Array.isArray(data.results) && data.results.length
    ) {
      const offset = Number(previous ?? 0) + data.results.length

      return offset < data.count ? String(offset) : null
    }

    if (data.next === undefined || data.next === null) {
      return null
    }

    if (typeof data.next !== "string") {
      return yield* new ProviderError({ reason: "Rejected" })
    }

    const offset = URL.parse(data.next, origin)?.searchParams.get("offset")

    if (!offset || !/^\d{1,12}$/.test(offset)) {
      return yield* new ProviderError({ reason: "Rejected" })
    }

    return offset
  }
)

const rows = Schema.Array(Schema.JsonObject)

/**
 * Returns one project page in the selected organization.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const discover = Effect.fnUntraced(function*(credential: Credential, kind: string, cursor?: string) {
  if (kind !== "project") return yield* new ProviderError({ reason: "Invalid" })

  const account = yield* profile(credential)
  const organizations = Schema.is(rows)(account.organizations) && account.organizations.length
    ? account.organizations
    : Schema.is(Schema.JsonObject)(account.organization)
    ? [account.organization]
    : []

  if (!organizations.length) {
    return yield* new ProviderError({ reason: "Rejected" })
  }

  if (cursor && cursor.split(":").length !== 2) {
    return yield* new ProviderError({ reason: "Invalid" })
  }

  const [organization, offset] = cursor?.split(":") ?? [String(organizations[0].id), "0"]

  if (!Schema.is(identifier)(organization) || !/^\d{1,12}$/.test(offset)) {
    return yield* new ProviderError({ reason: "Invalid" })
  }

  const index = organizations.findIndex((item) => item.id === organization)

  if (index < 0) {
    return yield* new ProviderError({ reason: "Invalid" })
  }

  const response = yield* send("posthog", credential, "", {
    path: "/api/organizations/" + organization + "/projects/",
    query: { offset, limit: 100 }
  })

  if (!Schema.is(rows)(response.results)) {
    return yield* new ProviderError({ reason: "Rejected" })
  }

  const next = yield* nextPage(response, offset)
  const other = organizations[index + 1]
  const targets: Array<{ id: string; label: string; kind: string }> = []

  for (const item of response.results) {
    if (!/^\d+$/.test(String(item.id))) {
      return yield* new ProviderError({ reason: "Rejected" })
    }

    targets.push({
      id: String(item.id),
      label: typeof item.name === "string" ? item.name : String(item.id),
      kind: "project"
    })
  }

  return { targets, next: next ? organization + ":" + next : other ? String(other.id) + ":0" : null }
})
