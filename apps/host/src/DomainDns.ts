/**
 * Review Cloudflare writes against exact names. Only reverse changes still carrying our operation marker.
 * @stability unstable
 * @since 0.0.1
 */
import { type Address, hostsFor, recordsFor } from "@envoyos/protocol/Domains"
import { Effect, Option, Redacted, Schema } from "effect"
import { HttpClient, HttpClientRequest } from "effect/http"
import { lookup } from "node:dns/promises"
import { isIP } from "node:net"

import { RemoteUnavailable, ReviewChanged } from "./HostError.ts"
import { boundedBody } from "./RemoteBody.ts"

const record = Schema.Struct({
  id: Schema.String.check(Schema.isPattern(/^[a-f0-9]{32}$/)),
  name: Schema.String,
  type: Schema.String,
  content: Schema.String,
  proxied: Schema.Boolean,
  comment: Schema.NullOr(Schema.String),
  ttl: Schema.Int,
  modified_on: Schema.String
})

/**
 * One DNS record change, with the record it replaces.
 * @internal
 */
export const DnsEdit = Schema.Struct({
  before: Schema.NullOr(record),
  name: Schema.String,
  type: Schema.String,
  content: Schema.String,
  proxied: Schema.Boolean
})

type Edit = typeof DnsEdit.Type
type RecordValue = typeof record.Type
type Credentials = { zone: string; token: string }
const envelope = Schema.fromJsonString(Schema.Struct({ success: Schema.Boolean, result: Schema.Unknown }))
// The zone and record path stay out of the error, so it names only the API.
const api = "https://api.cloudflare.com/client/v4"
const denied = "Cloudflare refused the request. Check the zone ID and a token with DNS Edit limited to this zone."

type Method = "GET" | "POST" | "PATCH" | "DELETE"

// Reviews and rollbacks take any client with these two operations, so tests pass an in-memory zone.
type Client = {
  readonly read: (name: string) => Effect.Effect<ReadonlyArray<RecordValue>, RemoteUnavailable>
  readonly send: (path: string, method?: Method, body?: object) => Effect.Effect<unknown, RemoteUnavailable>
}

/**
 * A DNS client for a Cloudflare zone.
 * @internal
 */
export const cloudflare = Effect.fnUntraced(function*(credentials: Redacted.Redacted<Credentials>) {
  const client = yield* HttpClient.HttpClient

  const send = Effect.fnUntraced(function*(path: string, method: Method = "GET", body?: object) {
    const { zone, token } = Redacted.value(credentials)
    const request = HttpClientRequest.make(method)(api + "/zones/" + zone + "/dns_records" + path, {
      headers: { Authorization: "Bearer " + token }
    })
    const failed = (status?: number) => new RemoteUnavailable({ message: denied, url: api, status })

    const { status, text } = yield* Effect.gen(function*() {
      const response = yield* client.execute(body ? HttpClientRequest.bodyJsonUnsafe(request, body) : request)
      const text = yield* boundedBody(response, 1048576)

      return { status: response.status, text }
    }).pipe(
      Effect.timeout("12 seconds"),
      Effect.mapError(() => failed())
    )
    if (Option.isNone(text)) return yield* failed(status)

    const output = yield* Schema.decodeUnknownEffect(envelope)(text.value.toString("utf8")).pipe(
      Effect.mapError(() => failed(status))
    )
    if (!output.success) return yield* failed(status)

    return output.result
  })

  const read = Effect.fnUntraced(function*(name: string) {
    const result = yield* send("?name=" + encodeURIComponent(name) + "&per_page=100")
    const entries = yield* Schema.decodeUnknownEffect(Schema.Array(Schema.Unknown))(result).pipe(
      Effect.mapError(() => new RemoteUnavailable({ message: denied, url: api }))
    )
    if (entries.length >= 100) {
      return yield* new RemoteUnavailable({
        message: "Too many records for " + name + ". Review this name manually.",
        url: api
      })
    }
    const values = entries.filter((row) =>
      typeof row === "object" && row !== null && "type" in row &&
      ["A", "AAAA", "CNAME", "NS"].includes(String(row.type))
    )
    return yield* Schema.decodeUnknownEffect(Schema.Array(record))(values).pipe(
      Effect.mapError(() =>
        new RemoteUnavailable({
          message: "Cloudflare returned unreadable records for " + name + ". Review this name manually.",
          url: api
        })
      )
    )
  })
  const zone: Client = { read, send }
  return zone
})

const matches = (row: RecordValue, edit: Omit<Edit, "before">) =>
  row.type === edit.type && row.name === edit.name && row.content === edit.content && row.proxied === edit.proxied

/**
 * The DNS changes the address needs for its host names.
 * @internal
 */
export const reviewDns = Effect.fnUntraced(function*(client: Client, address: Address, labels: ReadonlyArray<string>) {
  const changes: Array<Edit> = []
  for (const target of recordsFor(address, labels)) {
    const rows = yield* client.read(target.name)
    const [current] = rows
    if (rows.length > 1 || (current && (current.type !== target.type || current.name !== target.name))) {
      return yield* new RemoteUnavailable({
        message: "Review competing DNS records for " + target.name + " manually. Check both A and AAAA.",
        url: api
      })
    }
    if (!current || !matches(current, target)) changes.push({ ...target, before: current ?? null })
  }
  return changes
})

/**
 * Apply or roll back DNS changes, tagging each record with the operation.
 * @internal
 */
export const reconcileDns = Effect.fnUntraced(
  function*(client: Client, operation: string, changes: ReadonlyArray<Edit>, rollback: boolean) {
    const comment = "EnvoyOS " + operation
    const pending: Array<string> = []
    for (const edit of changes) {
      const { before, ...target } = edit
      const rows = yield* client.read(edit.name)
      const [current] = rows
      const ours = rows.length === 1 && current && matches(current, target) && current.comment === comment &&
        (!before || current.id === before.id)
      if (rollback) {
        if (ours) {
          if (before) {
            yield* client.send("/" + current.id, "PATCH", {
              content: before.content,
              proxied: before.proxied,
              comment: before.comment ?? "",
              ttl: before.ttl
            })
          } else yield* client.send("/" + current.id, "DELETE")
        } else if (rows.length > 1 || (before ? !current || !matches(current, before) : current)) {
          pending.push(edit.name)
        }
        continue
      }
      if (ours) continue
      if (
        rows.length > 1 || (before ? current?.id !== before.id || current.modified_on !== before.modified_on : current)
      ) {
        return yield* new ReviewChanged({
          message: "DNS changed after review. Cancel and review " + edit.name + " again."
        })
      }
      yield* client.send(before ? "/" + before.id : "", before ? "PATCH" : "POST", { ...target, comment, ttl: 1 })
    }
    return pending
  }
)

/**
 * The DNS problem for a name, if its addresses do not match the target.
 * @internal
 */
export function addressIssue(name: string, addresses: ReadonlyArray<string>, target: string) {
  if (!addresses.length) return "Waiting for DNS for " + name + ". Check the record and split DNS on the host."
  const normal = (ip: string) => isIP(ip) === 6 ? new URL("http://[" + ip + "]").hostname : ip
  if (isIP(target) && addresses.some((ip) => normal(ip) !== normal(target))) {
    return name + " resolves to " + addresses.join(", ") + ". Check stale A or AAAA records and split DNS."
  }
}

/**
 * Check that every host name resolves to the expected address.
 * @internal
 */
export const checkDns = Effect.fnUntraced(function*(address: Address, labels: ReadonlyArray<string>, sample: string) {
  const names = hostsFor(address, labels)
  if (address.wildcard) names.push(sample + "." + address.domain)
  yield* Effect.forEach(names, (name) => Effect.gen(function*() {
    const rows = yield* Effect.tryPromise(() => lookup(name, { all: true })).pipe(
      Effect.timeout("8 seconds"),
      Effect.orElseSucceed(() => [])
    )
    const issue = addressIssue(name, rows.map((row) => row.address), address.target)
    if (issue) return yield* new RemoteUnavailable({ message: issue, url: "dns:" + name })
  }), { concurrency: 4, discard: true })
  return names
})
