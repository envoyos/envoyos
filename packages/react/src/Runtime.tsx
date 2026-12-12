/**
 * One query registry per router and authenticated grant.
 * @stability unstable
 * @since 0.0.1
 */
import { RegistryContext, useAtomValue } from "@effect/atom-react"
import { makeClient } from "@envoyos/client/Client"
import { subscribe, type Subscription } from "@envoyos/client/Live"
import { Effect, Fiber, Stream } from "effect"
import { FetchHttpClient } from "effect/http"
import { Atom, AtomRegistry } from "effect/reactivity"
import { type ReactNode, useEffect, useSyncExternalStore } from "react"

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

  function query<A, E>(resource: string, read: (input: string) => Effect.Effect<A, E>) {
    const family = Atom.family((input: string) => {
      let lastRevision = -1
      const atom = Atom.make(Effect.suspend(() => {
        if (!active) return Effect.interrupt

        return read(input)
      }))

      return {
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

  function Boundary({ children, denied = null }: { children: ReactNode; denied?: ReactNode }) {
    const allowed = useSyncExternalStore((listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    }, () => active)

    return allowed ? <RegistryContext.Provider value={registry}>{children}</RegistryContext.Provider> : denied
  }

  return { registry, Boundary, query, revoke, scope }
}

/**
 * Subscribe inside the router boundary. Unmounting interrupts the event stream.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useLive(options: Subscription, receive: (event: Stream.Success<ReturnType<typeof subscribe>>) => void) {
  useEffect(() => {
    const fiber = subscribe(options).pipe(
      Stream.runForEach((event) => Effect.sync(() => receive(event))),
      Effect.runFork
    )

    return () => {
      Effect.runFork(Fiber.interrupt(fiber))
    }
  }, [options, receive])
}

/**
 * Read a preloaded atom from the enclosing router registry.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export { useAtomValue }
