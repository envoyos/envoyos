/**
 * Google account identity, target discovery and pagination.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, Schema } from "effect"

import { type Credential, ProviderError } from "../Contract.ts"
import { send } from "../Transport.ts"

/**
 * Fixed Google API origin.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const origin = "https://www.googleapis.com"

/**
 * Target kinds accepted by this account.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const kinds = ["account", "calendar", "file", "tasklist", "document", "spreadsheet", "presentation"]

const profile = (credential: Credential) => send("google", credential, origin, { path: "/oauth2/v3/userinfo" })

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
    const subject = account.sub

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
  function*(data: Schema.JsonObject) {
    if (data.nextPageToken === undefined || data.nextPageToken === null) {
      return null
    }

    if (typeof data.nextPageToken !== "string" || !data.nextPageToken || data.nextPageToken.length > 2048) {
      return yield* new ProviderError({ reason: "Rejected" })
    }

    return data.nextPageToken
  }
)

const rows = Schema.Array(Schema.JsonObject)

const mimeTypes: ReadonlyMap<string, string> = new Map([
  ["document", "application/vnd.google-apps.document"],
  ["presentation", "application/vnd.google-apps.presentation"],
  ["spreadsheet", "application/vnd.google-apps.spreadsheet"]
])

/**
 * Enumerates one target page for the requested kind and credential, without returning identity secrets.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const discover = Effect.fn("Provider.discover")(
  function*(credential: Credential, kind: string, cursor?: string) {
    if (kind === "account") {
      const { label } = yield* identify(credential)

      return { targets: [{ id: "me", label, kind }], next: null }
    }

    const calendar = kind === "calendar"
    const tasks = kind === "tasklist"
    const mime = mimeTypes.get(kind)

    if (!calendar && !tasks && kind !== "file" && !mime) {
      return yield* new ProviderError({ reason: "Invalid" })
    }

    const host = tasks ? "https://tasks.googleapis.com" : origin
    const path = calendar
      ? "/calendar/v3/users/me/calendarList"
      : tasks
      ? "/tasks/v1/users/@me/lists"
      : "/drive/v3/files"
    const query = calendar || tasks
      ? { pageToken: cursor }
      : {
        pageToken: cursor,
        fields: "nextPageToken,files(id,name,isAppAuthorized)",
        q: "trashed = false" + (mime ? " and mimeType = '" + mime + "'" : "")
      }

    const response = yield* send("google", credential, host, { path, query })
    const values = response[calendar || tasks ? "items" : "files"] ?? []

    if (!Schema.is(rows)(values)) {
      return yield* new ProviderError({ reason: "Rejected" })
    }

    const targets: Array<{ id: string; label: string; kind: string; appAuthorized?: boolean }> = []

    for (const value of values) {
      if (typeof value.id !== "string" || !value.id) {
        return yield* new ProviderError({ reason: "Rejected" })
      }

      const label = value.summary ?? value.title ?? value.name

      targets.push({
        id: value.id,
        kind,
        label: typeof label === "string" ? label : value.id,
        ...(!calendar && !tasks && { appAuthorized: value.isAppAuthorized === true })
      })
    }

    return { targets, next: yield* nextPage(response) }
  }
)
