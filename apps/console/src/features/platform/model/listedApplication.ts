/**
 * Joins what the server knows about an app with what the host reports.
 * @stability unstable
 * @since 0.0.1
 */
import type { HostStatus } from "@envoyos/protocol/Agent"

import type { HostRequestState } from "../hooks/useHostRequests.ts"
import type { ApplicationRow, ListedApplication } from "./application.ts"
import { hostActionProgress, isHostAction } from "./hostActions.ts"
import { appState } from "./installation.ts"

/**
 * The host's record of an app, or `undefined` for one the host does not run.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const managedApp = (host: typeof HostStatus.Type | null | undefined, app: ApplicationRow) =>
  host?.managed.find((item) => item.id === app.installation?.id)

/**
 * `app` as the list and its page show it. While `last` acts on it, its state names that action.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function listedApplication(
  app: ApplicationRow,
  host: typeof HostStatus.Type | null | undefined,
  last?: HostRequestState
): ListedApplication {
  const id = app.installation?.id
  const working = id && last?.phase === "running" && "id" in last.request && last.request.id === id
    ? last.request.action
    : undefined

  return {
    ...app,
    state: working && isHostAction(working) ? hostActionProgress[working] : appState(app, managedApp(host, app)),
    lastUsed: app.installation?.lastUsed,
    update: host?.updates?.items.find((item) => item.id === id)?.version
  }
}
