// Which of X's requests the page hook reads, decided before any body is read: only X's API, and only operations
// tide parses or keeps (`@envoyos/tide-x/Operations`, the list the server applies too). Refused operations (messages, tokens,
// settings) and dropped ones are never read at all. A dropped one is reported by name (`unknownOf`), so an operation X
// renamed shows up; a refused one, or any request on a private page, not even that.
import type { UnknownOperationRecord } from "@envoyos/tide-domain/capture/Capture"
import { captureRule, isBackground } from "@envoyos/tide-x/Operations"
import { isPrivatePage } from "@envoyos/tide-x/Pages"
import type { PageResponse, PageUnknown } from "./PageRecord.ts"

/**
 * X's API: `/i/api/…`, GraphQL and the REST versions, on x.com, twitter.com and their `api.` and `mobile.` hosts. The
 * desktop web app calls `x.com/i/api/…`; mobile web (Orion on iPhone) calls `api.x.com/graphql/…` and
 * `api.x.com/1.1/…`, with the same operation names.
 */
const X_API = /^https:\/\/(?:api\.|mobile\.)?(?:x|twitter)\.com\/(?:i\/api\/|graphql\/|1\.1\/|2\/)/

/** Bodies larger than this are left out rather than cut (half a JSON document parses as nothing); the record says so. */
export const MAX_BODY_CHARS = 16_000_000

/**
 * A request of X's API that tide reads: its operation, the GraphQL variables its URL carries, X's query id (GraphQL
 * only) and the request's path.
 */
export interface XRequest {
  readonly operation: string
  readonly graphql: boolean
  readonly variables: Record<string, unknown> | undefined
  readonly queryId: string | undefined
  readonly path: string
}

const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

// The operation at `url` on X's API: a GraphQL operation's name (with its query id) or a REST path without `/i/api`.
const operationAt = (url: string, base: string) => {
  let parsed: URL
  try {
    parsed = new URL(url, base)
  } catch {
    return undefined
  }
  if (!X_API.test(parsed.href)) return undefined
  const graphql = parsed.pathname.match(/\/graphql\/([^/]+)\/([^/]+)$/)
  return {
    url: parsed,
    operation: graphql?.[2] ?? parsed.pathname.replace(/^\/i\/api/, ""),
    queryId: graphql?.[1],
    graphql: graphql !== null
  }
}

/**
 * The request at `url` if tide reads its response: a GraphQL operation's name or a REST path (`/1.1/…`, `/2/…`, without
 * `/i/api`), whose rule is `parsed` or `kept`. Anything else, including what tide must never keep, is `undefined`.
 */
export const requestOf = (url: string, base: string): XRequest | undefined => {
  const at = operationAt(url, base)
  if (at === undefined) return undefined
  const rule = captureRule(at.operation)
  if (rule !== "parsed" && rule !== "kept") return undefined

  const variables = parseJson(at.url.searchParams.get("variables") ?? "")
  return {
    operation: at.operation,
    graphql: at.graphql,
    variables: isRecord(variables) ? variables : undefined,
    queryId: at.queryId,
    path: at.url.pathname
  }
}

/** A request of X's API that tide doesn't read, as it is reported: never its values, never its body. */
export type UnknownRequest = Pick<UnknownOperationRecord, "operation" | "queryId" | "variableKeys" | "pagePath">

/**
 * The request at `url`, made on the page at `base`, if it is one of X's API that tide doesn't read and may report:
 * its operation, X's query id and the names of the variables its URL carries. `undefined` for anything tide reads,
 * anything it must never keep, anything on a private page (messages, settings, sign-in, payments) and anything that
 * isn't X's API.
 */
export const unknownOf = (url: string, base: string): UnknownRequest | undefined => {
  const at = operationAt(url, base)
  if (at === undefined || captureRule(at.operation) !== "dropped" || isBackground(at.operation)) return undefined
  const pagePath = new URL(base).pathname
  if (isPrivatePage(pagePath)) return undefined

  const variables = parseJson(at.url.searchParams.get("variables") ?? "")
  return {
    operation: at.operation,
    ...(at.queryId === undefined ? {} : { queryId: at.queryId }),
    ...(isRecord(variables) ? { variableKeys: Object.keys(variables).sort() } : {}),
    pagePath
  }
}

/** The report of an unknown request once X answered: its size from `content-length`, never from its body. */
export const unknownResponseOf = (input: {
  readonly request: UnknownRequest
  readonly method: string
  readonly status: number
  readonly contentLength: string | null
}): PageUnknown => {
  const bytes = input.contentLength === null ? NaN : Number(input.contentLength)
  return {
    kind: "unknown",
    ...input.request,
    method: input.method.toUpperCase(),
    status: input.status,
    bytes: Number.isInteger(bytes) && bytes >= 0 ? bytes : null
  }
}

/**
 * What a request's body asked, as tide keeps it: a GraphQL body's `variables` (never its `features`, a flag map sent
 * with every request), or a REST write's form fields.
 */
export const askedOf = (request: XRequest, body: unknown): Pick<PageResponse, "variables" | "requestBody"> => {
  const text = body instanceof URLSearchParams ? body.toString() : typeof body === "string" ? body : undefined
  if (text === undefined) return request.variables === undefined ? {} : { variables: request.variables }

  const json = parseJson(text)
  if (request.graphql && isRecord(json) && isRecord(json["variables"])) return { variables: json["variables"] }
  if (request.graphql) return request.variables === undefined ? {} : { variables: request.variables }
  if (isRecord(json)) return { requestBody: json }
  return { requestBody: Object.fromEntries(new URLSearchParams(text)) }
}

/**
 * A response of `request` as the page captured it, or `undefined` when it isn't JSON. One too large to keep is
 * recorded without its body, with its length.
 */
export const responseOf = (input: {
  readonly request: XRequest
  readonly asked: Pick<PageResponse, "variables" | "requestBody">
  readonly method: string
  readonly status: number
  readonly contentType: string | null
  readonly body: string
  readonly pageUrl: string
}): PageResponse | undefined => {
  if (!/json/.test(input.contentType ?? "")) return undefined
  // Too large to keep: recorded without its body, so tide knows what it missed.
  const large = input.body.length > MAX_BODY_CHARS
  return {
    kind: "response",
    operation: input.request.operation,
    method: input.method.toUpperCase(),
    status: input.status,
    ...input.asked,
    body: large ? "" : input.body,
    ...(large ? { bodyChars: input.body.length } : {}),
    pageUrl: input.pageUrl,
    ...(input.request.queryId === undefined ? {} : { queryId: input.request.queryId }),
    path: input.request.path
  }
}
