/**
 * One query registry per router and authenticated grant.
 * @stability unstable
 * @since 0.0.1
 */
import { RegistryContext, useAtomMount } from "@effect/atom-react"
import type { Availability } from "@envoyos/sdk/Capability"
import { session as readSession } from "@envoyos/sdk/Client"
import type { Session } from "@envoyos/sdk/Session"
import { Effect, Stream } from "effect"
import { FetchHttpClient, type HttpClient } from "effect/http"
import { Atom, AtomRegistry } from "effect/reactivity"
import { createContext, type ReactNode, use, useMemo, useState, useSyncExternalStore } from "react"
import { useEventCallback } from "usehooks-ts"
import { subscribe, type Subscription } from "./Live.ts"

/**
 * Resolve the current app cookie through the typed HTTP contract.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const session = (baseUrl: string) => readSession(baseUrl).pipe(Effect.provide(FetchHttpClient.layer))

/**
 * Cache boundary for one app and one actor at a particular access revision.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Grant {
  readonly app: string
  readonly principal: string
  readonly grantRevision: string
  readonly session?: Session
  readonly capabilities?: Readonly<Record<string, Availability>>
}

const GrantContext = createContext<(Grant & { readonly revoke: () => void }) | null>(null)

/**
 * Return the current session. Standalone apps may run without an account.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useSession() {
  return use(GrantContext)?.session
}

/**
 * Resolve an optional feature for display. Only the API may authorize its use.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useCapability(name: string): Availability {
  const states = use(GrantContext)?.capabilities
  return states && Object.hasOwn(states, name) ? states[name] : { _tag: "NotConfigured" }
}

/**
 * Construct once per grant. Discard the instance when the principal or grant changes.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function createRuntime(scope: Grant) {
  if (scope.session && scope.session.actor.id !== scope.principal) {
    throw new Error("The session actor must match the runtime principal")
  }
  const registry = AtomRegistry.make({ defaultIdleTTL: 30000 })
  const listeners = new Set<() => void>()

  let active = true

  function revoke() {
    if (!active) return

    active = false
    listeners.forEach((listener) => listener())
    registry.dispose()
  }

  const grant = { ...scope, revoke }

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

          lastRevision = revision ?? -1
          registry.refresh(atom)
        }
      }
    })

    return family
  }

  function mutation<Input, A, E>(
    write: (input: Input) => Effect.Effect<A, E, HttpClient.HttpClient>,
    invalidate: ReadonlyArray<{ readonly registry: AtomRegistry.AtomRegistry; readonly invalidate: () => void }> = []
  ) {
    if (invalidate.some((query) => query.registry !== registry)) {
      throw new Error("A mutation may only refresh its own grant")
    }
    const atom = Atom.fn<Input>()((input) =>
      request(write, input).pipe(
        Effect.tap(() => Effect.sync(() => {
          for (const query of invalidate) query.invalidate()
        }))
      )
    ).pipe(Atom.setIdleTTL(0))

    return { registry, atom }
  }

  function Boundary({ children, denied = null }: { children: ReactNode; denied?: ReactNode }) {
    const allowed = useSyncExternalStore(
      (listener) => {
        listeners.add(listener)
        return () => listeners.delete(listener)
      },
      () => active,
      () => active
    )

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
  const principal = grant?.principal ?? options.principal
  const baseUrl = String(options.baseUrl)

  const watch = useMemo(() =>
    Atom.make(
      subscribe({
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
    ).pipe(Atom.setIdleTTL(0)), [app, baseUrl, principal, resource, id, grant, notify, status])

  useAtomMount(watch)

  return connection
}

/**
 * Read a preloaded atom from the enclosing router registry.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export { useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react"

/**
 * Mark the first committed interactive surface once per navigation.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export function launchMark(stage: "frame" | "navigation" | "useful") {
  const name = "envoyos." + stage
  if (!performance.getEntriesByName(name, "mark").length) performance.mark(name)
}

export { bootstrap } from "@envoyos/sdk/Client"
