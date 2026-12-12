/**
 * One query registry per router and authenticated grant.
 * @stability unstable
 * @since 0.0.1
 */
import { RegistryContext, useAtomMount } from "@effect/atom-react"
import { makeClient } from "@envoyos/client/Client"
import { subscribe, type Subscription } from "@envoyos/client/Live"
import { Effect, Stream } from "effect"
import { FetchHttpClient, type HttpClient } from "effect/http"
import { Atom, AtomRegistry } from "effect/reactivity"
import { createContext, type ReactNode, use, useMemo, useState, useSyncExternalStore } from "react"
import { useEventCallback } from "usehooks-ts"

/**
 * Resolve the current app cookie through the typed HTTP contract.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const session = (baseUrl: string) =>
  makeClient(baseUrl).pipe(
    Effect.flatMap((client) => client.session()),
    Effect.provide(FetchHttpClient.layer)
  )

const GrantContext = createContext<
  {
    readonly app: string
    readonly principal: string
    readonly revoke: () => void
  } | null
>(null)

/**
 * Construct once per grant. Discard the instance when the principal or grant changes.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function createRuntime(scope: { principal: string; app: string; grantRevision: string }) {
  const registry = AtomRegistry.make({ defaultIdleTTL: 30000 })
  const listeners = new Set<() => void>()

  let active = true

  function revoke() {
    if (!active) return

    active = false
    listeners.forEach((listener) => listener())
    registry.dispose()
  }

  const grant = { app: scope.app, principal: scope.principal, revoke }

  function request<Input, A, E>(operation: (input: Input) => Effect.Effect<A, E, HttpClient.HttpClient>, input: Input) {
    return Effect.suspend(() =>
      active ? operation(input).pipe(Effect.provide(FetchHttpClient.layer)) : Effect.interrupt
    )
  }

  function query<A, E>(resource: string, read: (input: string) => Effect.Effect<A, E, HttpClient.HttpClient>) {
    const family = Atom.family((input: string) => {
      let lastRevision = -1
      const atom = Atom.make(request(read, input))

      return {
        registry,
        app: scope.app,
        atom,
        resource,
        preload: Effect.suspend(() => active ? AtomRegistry.getResult(registry, atom) : Effect.interrupt),
        invalidate(revision?: number) {
          if (!active || (revision !== undefined && revision <= lastRevision)) return

          if (revision !== undefined) lastRevision = revision
          registry.refresh(atom)
        }
      }
    })

    return family
  }

  function mutation<Input, A, E>(write: (input: Input) => Effect.Effect<A, E, HttpClient.HttpClient>) {
    const atom = Atom.fn<Input>()((input) => request(write, input)).pipe(Atom.setIdleTTL(0))

    return { registry, atom }
  }

  function Boundary({ children, denied = null }: { children: ReactNode; denied?: ReactNode }) {
    const allowed = useSyncExternalStore((listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    }, () => active)

    if (!allowed) return denied

    return (
      <GrantContext value={grant}>
        <RegistryContext.Provider value={registry}>{children}</RegistryContext.Provider>
      </GrantContext>
    )
  }

  return { registry, Boundary, query, mutation, revoke, scope }
}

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
  const current = use(GrantContext)
  const grant = current?.app === options.app ? current : null

  const notify = useEventCallback((event: Stream.Success<ReturnType<typeof subscribe>>) => receive?.(event))

  const [connection, setConnection] = useState<Parameters<NonNullable<Subscription["onStatus"]>>[0]>("connecting")
  const status = useEventCallback((value: typeof connection) => {
    setConnection(value)
    options.onStatus?.(value)
  })

  const { app, resource, id } = options
  const baseUrl = String(options.baseUrl)

  const watch = useMemo(() =>
    Atom.make(Effect.gen(function*() {
      let revoked = false

      yield* subscribe({ app, baseUrl, ...(resource ? { resource } : {}), ...(id ? { id } : {}), onStatus: status })
        .pipe(
          Stream.runForEach((event) => Effect.sync(() => {
            if ("revoked" in event) {
              revoked = true
              grant?.revoke()
            }

            notify(event)
          }))
        )

      if (!grant || revoked) return

      // EventSource hides the HTTP status, including a 401 after an offline revocation.
      yield* session(baseUrl).pipe(Effect.match({
        onFailure: (error) => {
          if (error._tag === "Unauthorized") grant.revoke()
        },
        onSuccess: ({ actor }) => {
          if (actor.id !== grant.principal) grant.revoke()
        }
      }))
    })).pipe(Atom.setIdleTTL(0)), [app, baseUrl, resource, id, grant, notify, status])

  useAtomMount(watch)

  return connection
}

/**
 * Read a preloaded atom from the enclosing router registry.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export { useAtomRefresh, useAtomValue } from "@effect/atom-react"
