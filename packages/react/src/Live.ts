/// <reference lib="dom" />

/**
 * Scoped live subscriptions for direct and proxied browser applications.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { session } from "@envoyos/sdk/Client"
import { LiveMessage } from "@envoyos/sdk/Live"
import * as Effect from "effect/Effect"
import { FetchHttpClient, HttpClientError } from "effect/http"
import * as Metric from "effect/Metric"
import * as Option from "effect/Option"
import * as Queue from "effect/Queue"
import * as Schema from "effect/Schema"
import * as Stream from "effect/Stream"

/**
 * An absolute app API prefix and the set of resources to watch.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Subscription {
  readonly baseUrl: string | URL
  readonly app: string
  readonly principal?: string
  readonly resource?: string
  readonly id?: string
  readonly onStatus?: (status: "connecting" | "connected" | "disconnected" | "closed" | "revoked") => void
}

const decode = Schema.decodeUnknownOption(Schema.fromJsonString(LiveMessage))
const capacity = 32

/**
 * Opens a credentialed stream when consumed. An initial refresh follows server registration
 * and each reconnect. Revalidate on refresh and fetch changed records through the app API.
 * Recheck the session after an opaque HTTP failure. Revocation ends the stream. Interrupt consumption to unsubscribe.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const subscribe = ({ app, baseUrl, id, onStatus, principal, resource }: Subscription) =>
  Stream.callback<typeof LiveMessage.Type>((queue) => Effect.gen(function*() {
    const url = new URL(baseUrl)
    url.pathname = url.pathname.replace(/\/$/, "") + "/live"
    if (resource) url.searchParams.set("resource", resource)
    if (id) url.searchParams.set("id", id)

    const context = yield* Effect.context<never>()
    const closed = yield* Queue.sliding<void>(1)
    let delay = 1000
    let rechecking = false
    let offline = false
    let opened = false
    let source: EventSource | undefined
    const listeners = new AbortController()
    const revisions = new Map<string, number>()

    function refresh() {
      revisions.clear()
      Queue.offerUnsafe(queue, { refresh: true })
    }

    function disconnect() {
      if (source) {
        source.onopen = source.onerror = source.onmessage = null
        source.close()
      }
      source = undefined
    }

    function revoke() {
      Queue.offerUnsafe(queue, { revoked: true })
      listeners.abort()
      disconnect()
      onStatus?.("revoked")
      Queue.endUnsafe(queue)
    }

    function connect() {
      if (source || offline || rechecking || listeners.signal.aborted) return
      onStatus?.("connecting")
      source = new EventSource(url, { withCredentials: true })
      source.onopen = () => {
        if (opened) Metric.counter("platform_live_reconnects").updateUnsafe(1, context)
        delay = 1000
        opened = true
        onStatus?.("connected")
      }
      source.onerror = () => {
        if (source?.readyState === EventSource.CLOSED) {
          disconnect()
          rechecking = true
          Queue.offerUnsafe(closed, undefined)
        }
        onStatus?.("disconnected")
      }
      source.onmessage = (event) => {
        const decoded = decode(event.data)
        if (Option.isNone(decoded)) return refresh()

        const message = decoded.value
        if ("revoked" in message) return revoke()
        if ("refresh" in message) return refresh()
        if (message.app !== app || resource && message.resource !== resource || id && message.id !== id) return

        const key = JSON.stringify([message.resource, message.id])
        const previous = revisions.get(key)
        if (previous !== undefined && message.revision <= previous) return

        // A full refresh covers every invalidation displaced by a slow reader.
        if (Queue.sizeUnsafe(queue) >= capacity || revisions.size >= 512) return refresh()
        revisions.set(key, message.revision)
        Queue.offerUnsafe(queue, message)
      }
    }

    yield* Effect.addFinalizer(() => Effect.sync(() => {
      listeners.abort()
      disconnect()
    }))

    // EventSource hides the HTTP status. A proxy outage and a revoked session both look closed.
    yield* Effect.forever(Effect.gen(function*() {
      yield* Queue.take(closed)
      const allowed = yield* session(baseUrl).pipe(
        Effect.provide(FetchHttpClient.layer),
        Effect.timeout("10 seconds"),
        Effect.match({
          // A 401 ends the session. A 403 keeps it but removes this app's grant, so access ends either way.
          onFailure: (error) =>
            error._tag === "Unauthorized" || error._tag === "Forbidden" ||
              (HttpClientError.isHttpClientError(error) &&
                (error.response?.status === 401 || error.response?.status === 403))
              ? false
              : undefined,
          onSuccess: ({ actor }) => !principal || actor.id === principal
        })
      )
      if (allowed === false) return revoke()
      yield* Effect.sleep(delay)
      delay = Math.min(delay * 2, 30000)
      if (allowed === undefined) {
        Queue.offerUnsafe(closed, undefined)
      } else {
        rechecking = false
        connect()
      }
    })).pipe(Effect.forkScoped)

    const { signal } = listeners
    window.addEventListener("offline", () => {
      offline = true
      disconnect()
      onStatus?.("disconnected")
    }, { signal })
    window.addEventListener("online", () => {
      offline = false
      connect()
    }, { signal })
    connect()

    return yield* Effect.forever(Effect.gen(function*() {
      yield* Effect.sleep("30 seconds")
      if (source?.readyState === EventSource.OPEN) refresh()
    }))
  }), { bufferSize: capacity, strategy: "sliding" })
