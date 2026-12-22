/**
 * The `execution` group: runs, jobs, worker policies and approvals. Reads answer from the world through `executionFixtures`, so the encode
 * test checks what is served. An endpoint the world does not cover yet dies with `unsimulated`; the route test
 * reports it. Endpoints are grouped by the domain that simulates them.
 * @stability unstable
 * @since 0.0.1
 */
import type { execution } from "@envoyos/api/Workflows"
import { EnvoyosApi } from "@envoyos/client/Atoms"
import type * as Testing from "@envoyos/preview/Testing"
import { unsimulated } from "@envoyos/preview/Transport"
import { HttpApiBuilder } from "effect/http-api"

import type { World } from "../world/World.ts"

/**
 * What each simulated read of `execution` serves, built from the world.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const executionFixtures = {
  execution: {}
} satisfies Testing.Fixtures<typeof execution, World>

/**
 * The `execution` handlers.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const executionGroup = HttpApiBuilder.group(EnvoyosApi, "execution", (handlers) =>
  handlers.handleAll({
    // Domain B: execution, activity, access and data
    policies: () => unsimulated("execution", "policies"),
    policy: () => unsimulated("execution", "policy"),
    jobs: () => unsimulated("execution", "jobs"),
    job: () => unsimulated("execution", "job"),
    runs: () => unsimulated("execution", "runs"),
    inspect: () => unsimulated("execution", "inspect"),
    journal: () => unsimulated("execution", "journal"),
    resolveJournal: () => unsimulated("execution", "resolveJournal"),
    attempts: () => unsimulated("execution", "attempts"),
    progress: () => unsimulated("execution", "progress"),
    cancel: () => unsimulated("execution", "cancel"),
    retry: () => unsimulated("execution", "retry"),
    signal: () => unsimulated("execution", "signal"),
    approvals: () => unsimulated("execution", "approvals"),
    approval: () => unsimulated("execution", "approval"),
    approve: () => unsimulated("execution", "approve"),
    reject: () => unsimulated("execution", "reject")
  }))
