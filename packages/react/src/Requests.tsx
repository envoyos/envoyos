/**
 * Grant-bound subscriptions and rendering for Effect HTTP operations.
 * @stability unstable
 * @since 0.0.1
 */
import { RegistryContext, useAtom, useAtomSet, useAtomValue } from "@effect/atom-react"
import type { Cause } from "effect"
import type { AsyncResult, Atom, AtomRegistry } from "effect/reactivity"
import { type ReactNode, use } from "react"

import type { Subscription } from "./Live.ts"

import { useLive } from "./Live.ts"

interface Bound<T> {
  readonly atom: T
  readonly registry: AtomRegistry.AtomRegistry
}

interface Query<A, E> extends Bound<Atom.Atom<AsyncResult.AsyncResult<A, E>>> {
  readonly app: string
  readonly resource: string
  readonly invalidate: (revision?: number) => void
}

function useBoundAtom<T>(operation: Bound<T>) {
  if (use(RegistryContext) !== operation.registry) {
    throw new Error("Mount the operation inside its own runtime.Boundary")
  }

  return operation.atom
}

/**
 * Subscribe to the same read a route loader preloaded. `refresh` reads this one atom again and keeps the previous
 * result while it loads. It never invalidates other queries.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useQuery<A, E>(query: Query<A, E>) {
  const atom = useBoundAtom(query)
  const result = useAtomValue(atom)

  return { result, refresh: () => query.registry.refresh(atom) }
}

/**
 * Refresh a query on resource changes and reconnects. Only a single record
 * has an ordered revision history. Collection hints always trigger a read.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useLiveQuery<A, E>(query: Query<A, E>, options: Omit<Subscription, "app" | "resource">) {
  const read = useQuery(query)
  const connection = useLive({ ...options, app: query.app, resource: query.resource }, (event) => {
    if ("revoked" in event) return

    query.invalidate(options.id && "revision" in event ? event.revision : undefined)
  })

  return { ...read, connection }
}

/**
 * Submit a typed command. A new submission interrupts the previous one.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useMutation<Input, A, E>(command: Bound<Atom.AtomResultFn<Input, A, E>>) {
  const atom = useBoundAtom(command)
  const [result, submit] = useAtom(atom)
  const submitExit = useAtomSet(atom, { mode: "promiseExit" })

  return { result, submitExit, submit: (input: Input) => submit(() => input) }
}

/**
 * Render the latest value during refresh and keep typed failure causes available.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function QueryResult<A, E>({ result, pending, failure, children }: {
  readonly result: AsyncResult.AsyncResult<A, E>
  readonly pending: ReactNode
  readonly failure: (cause: Cause.Cause<E>) => ReactNode
  readonly children: (value: A, refreshing: boolean) => ReactNode
}) {
  switch (result._tag) {
    case "Initial":
      return pending
    case "Failure":
      return failure(result.cause)
    case "Success":
      return children(result.value, result.waiting)
  }
}
