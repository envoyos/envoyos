/// <reference lib="dom" />

/**
 * Scoped live subscriptions for direct and proxied browser applications.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomMount, useAtomValue } from "@effect/atom-react"
import { session } from "@envoyos/sdk/Client"
import { LiveMessage } from "@envoyos/sdk/Live"
import * as Effect from "effect/Effect"
import { type HttpClient, HttpClientError } from "effect/http"
import * as Metric from "effect/Metric"
import * as Option from "effect/Option"
import * as Queue from "effect/Queue"
import * as Atom from "effect/reactivity/Atom"
import * as Schema from "effect/Schema"
import * as Stream from "effect/Stream"
import { useMemo, useState } from "react"
import { useEventCallback } from "usehooks-ts"

import { httpRuntime, useGrant } from "./Runtime.tsx"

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
 * Opens a credentialed stream when consumed. The server sends a refresh after registration, after each
 * reconnect and after any gap in its delivery. No timer forces one. Revalidate on refresh and fetch changed
 * records through the app API. Recheck the session after an opaque HTTP failure. Revocation ends the stream.
 * Interrupt consumption to unsubscribe. The session recheck needs an `HttpClient`; mount the stream through
 * `httpRuntime` from `@envoyos/react/Runtime`.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const subscribe = ({ app, baseUrl, id, onStatus, principal, resource }: Subscription) =>
  Stream.callback<typeof LiveMessage.Type, never, HttpClient.HttpClient>((queue) => Effect.gen(function*() {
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
  }), { bufferSize: capacity, strategy: "sliding" })

/**
 * Where live messages come from. Production uses `subscribe`; a preview sets its simulated stream on its registry, so
 * the code that consumes the stream is the same in both modes.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface LiveSource {
  readonly subscribe: (
    subscription: Subscription
  ) => Stream.Stream<typeof LiveMessage.Type, never, HttpClient.HttpClient>
}

/**
 * The registry's live source. Read it where a stream starts, for example
 * `get(liveSourceAtom).subscribe({ baseUrl, app })` inside an atom.
 *
 * @stability unstable
 * @category atoms
 * @since 0.0.1
 */
export const liveSourceAtom = Atom.make<LiveSource>({ subscribe }).pipe(Atom.keepAlive)

/**
 * Return the connection status and subscribe inside the router boundary. A revoked stream clears the grant. If a
 * reconnect closes without a final event, confirm access through the session endpoint.
 * Network failure alone must not discard drafts.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useLive(
  options: Subscription,
  receive?: (event: Stream.Success<ReturnType<typeof subscribe>>) => void
) {
  const current = useGrant()
  const grant = current?.app === options.app ? current : null

  const notify = useEventCallback((event: Stream.Success<ReturnType<typeof subscribe>>) => receive?.(event))

  const [connection, setConnection] = useState<Parameters<NonNullable<Subscription["onStatus"]>>[0]>("connecting")
  const status = useEventCallback((value: typeof connection) => {
    setConnection(value)
    options.onStatus?.(value)
  })

  const { app, resource, id } = options
  const principal = grant?.principal ?? options.principal
  const baseUrl = String(options.baseUrl)

  const source = useAtomValue(liveSourceAtom)
  const watch = useMemo(() =>
    httpRuntime.atom(
      source.subscribe({
        app,
        baseUrl,
        ...(principal ? { principal } : {}),
        ...(resource ? { resource } : {}),
        ...(id ? { id } : {}),
        onStatus: status
      }).pipe(
        Stream.runForEach((event) => Effect.sync(() => {
          if ("revoked" in event) grant?.revoke()
          notify(event)
        }))
      )
    ).pipe(Atom.setIdleTTL(0)), [source, app, baseUrl, principal, resource, id, grant, notify, status])

  useAtomMount(watch)

  return connection
}
