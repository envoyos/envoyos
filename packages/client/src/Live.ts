/// <reference lib="dom" />

/**
 * Scoped live subscriptions for direct and proxied browser applications.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { LiveMessage } from "@envoyos/api/Live"
import * as Effect from "effect/Effect"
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
  readonly resource?: string
  readonly id?: string
  readonly onStatus?: (status: "connecting" | "connected" | "disconnected" | "closed" | "revoked") => void
}

const decode = Schema.decodeUnknownOption(Schema.fromJsonString(LiveMessage))
const capacity = 32
const reconnects = Metric.counter("platform_live_reconnects")

/**
 * Opens a credentialed stream when consumed. An initial refresh follows server registration
 * and each reconnect. Revalidate on refresh and fetch changed records through the app API.
 * Revocation or a terminal HTTP error ends the stream. Interrupt consumption to unsubscribe.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const subscribe = ({ app, baseUrl, id, onStatus, resource }: Subscription) =>
  Stream.callback<typeof LiveMessage.Type>((queue) => Effect.gen(function*() {
    const url = new URL(baseUrl)
    url.pathname = url.pathname.replace(/\/$/, "") + "/live"
    if (resource) url.searchParams.set("resource", resource)
    if (id) url.searchParams.set("id", id)

    const context = yield* Effect.context<never>()
    let opened = false
    let source: EventSource | undefined
    const listeners = new AbortController()
    const revisions = new Map<string, number>()

    function refresh() {
      revisions.clear()
      Queue.offerUnsafe(queue, { refresh: true })
    }

    function disconnect() {
      source?.close()
      source = undefined
    }

    function finish(status: "closed" | "revoked") {
      listeners.abort()
      disconnect()
      onStatus?.(status)
      Queue.endUnsafe(queue)
    }

    function connect() {
      if (source) return
      onStatus?.("connecting")
      source = new EventSource(url, { withCredentials: true })
      source.onopen = () => {
        if (opened) reconnects.updateUnsafe(1, context)
        opened = true
        onStatus?.("connected")
      }
      source.onerror = () => {
        if (source?.readyState === EventSource.CLOSED) return finish("closed")
        onStatus?.("disconnected")
      }
      source.onmessage = (event) => {
        const decoded = decode(event.data)
        if (Option.isNone(decoded)) return refresh()

        const message = decoded.value
        if ("revoked" in message) {
          Queue.offerUnsafe(queue, message)
          return finish("revoked")
        }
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

    const { signal } = listeners
    window.addEventListener("offline", () => {
      disconnect()
      onStatus?.("disconnected")
    }, { signal })
    window.addEventListener("online", connect, { signal })
    connect()

    return yield* Effect.forever(Effect.gen(function*() {
      yield* Effect.sleep("30 seconds")
      if (source?.readyState === EventSource.OPEN) refresh()
    }))
  }), { bufferSize: capacity, strategy: "sliding" })
