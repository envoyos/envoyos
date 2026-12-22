/**
 * One query registry per router and authenticated grant.
 * @stability unstable
 * @since 0.0.1
 */
import { RegistryContext } from "@effect/atom-react"
import type { Availability } from "@envoyos/sdk/Capability"
import type { Session } from "@envoyos/sdk/Session"
import { Effect } from "effect"
import { FetchHttpClient, type HttpClient } from "effect/http"
import { Atom, AtomRegistry } from "effect/reactivity"
import { createContext, type ReactNode, use, useSyncExternalStore } from "react"

/**
 * The browser HTTP transport. Every registry builds it once, and each grant's queries, mutations and live streams
 * share it. Mount other HTTP atoms through it instead of providing a client per request.
 * @stability unstable
 * @category runtime
 * @since 0.0.1
 */
export const httpRuntime = Atom.runtime(FetchHttpClient.layer)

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

/** @internal The grant of the enclosing boundary, or `null` outside one. */
export function useGrant() {
  return use(GrantContext)
}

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
 * Construct once per grant. Discard the instance when the principal or grant changes. `initialValues` seeds atoms
 * the launch already read, such as a bootstrap's answers, so their first mount makes no request.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function createRuntime(
  scope: Grant,
  initialValues?: Iterable<readonly [Atom.Atom<any>, any, Atom.InitialValueOptions?]>
) {
  if (scope.session && scope.session.actor.id !== scope.principal) {
    throw new Error("The session actor must match the runtime principal")
  }
  const registry = AtomRegistry.make({ defaultIdleTTL: 30000, initialValues })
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
    return Effect.suspend(() => active ? operation(input) : Effect.interrupt)
  }

  function query<A, E>(resource: string, read: (input: string) => Effect.Effect<A, E, HttpClient.HttpClient>) {
    const family = Atom.family((input: string) => {
      let lastRevision = -1
      const atom = httpRuntime.atom(request(read, input))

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
    const atom = httpRuntime.fn<Input>()((input) =>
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
 * Read a preloaded atom from the enclosing router registry.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export { useAtomMount, useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react"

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
