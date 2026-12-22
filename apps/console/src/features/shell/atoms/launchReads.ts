/**
 * The shell's first reads, answered by the Console bootstrap.
 * @stability unstable
 * @since 0.0.1
 */
import type { ConsoleShell } from "@envoyos/api/Dashboard"
import { AsyncResult, type Atom } from "effect/reactivity"

import { unreadTotalAtom } from "../../activity/atoms/inbox.ts"
import { providersAtom } from "../../intelligence/atoms/providers.ts"
import { installedAtom, registeredAtom } from "../../platform/atoms/applications.ts"

// The seed stands in for the first request only. A refresh or a live hint for the atom's keys reads the endpoint.
const seed = <A, E>(atom: Atom.Atom<AsyncResult.AsyncResult<A, E>>, value: A) =>
  [atom, AsyncResult.success(value), { skipInitialRun: true }] as const

/**
 * Registry initial values that seed the shell's queries with the bootstrap's answers, so the shell makes no
 * request of its own on launch.
 * @stability unstable
 * @category atoms
 * @since 0.0.1
 */
export function launchReads(shell: ConsoleShell) {
  return [
    seed(unreadTotalAtom, { count: shell.unread }),
    seed(providersAtom, shell.providers),
    seed(registeredAtom, shell.applications),
    seed(installedAtom, shell.installations)
  ]
}
