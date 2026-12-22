/**
 * The `integrations` group: accounts, bindings, tools, flows and integrations. Reads answer from the world through `integrationsFixtures`, so the encode
 * test checks what is served. An endpoint the world does not cover yet dies with `unsimulated`; the route test
 * reports it. Endpoints are grouped by the domain that simulates them.
 * @stability unstable
 * @since 0.0.1
 */
import type { integrations } from "@envoyos/api/Integrations"
import { EnvoyosApi } from "@envoyos/client/Atoms"
import type * as Testing from "@envoyos/preview/Testing"
import { unsimulated } from "@envoyos/preview/Transport"
import { HttpApiBuilder } from "effect/http-api"

import type { World } from "../world/World.ts"

/**
 * What each simulated read of `integrations` serves, built from the world.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const integrationsFixtures = {
  integrations: {}
} satisfies Testing.Fixtures<typeof integrations, World>

/**
 * The `integrations` handlers.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const integrationsGroup = HttpApiBuilder.group(EnvoyosApi, "integrations", (handlers) =>
  handlers.handleAll({
    // Domain C: observability, intelligence and connections
    providers: () => unsimulated("integrations", "providers"),
    operations: () => unsimulated("integrations", "operations"),
    describe: () => unsimulated("integrations", "describe"),
    previewOperation: () => unsimulated("integrations", "previewOperation"),
    resumeOperation: () => unsimulated("integrations", "resumeOperation"),
    testOperation: () => unsimulated("integrations", "testOperation"),
    discoverApi: () => unsimulated("integrations", "discoverApi"),
    authorizeApi: () => unsimulated("integrations", "authorizeApi"),
    importOpenApi: () => unsimulated("integrations", "importOpenApi"),
    connections: () => unsimulated("integrations", "connections"),
    connection: () => unsimulated("integrations", "connection"),
    registrations: () => unsimulated("integrations", "registrations"),
    oauth: () => unsimulated("integrations", "oauth"),
    workspace: () => unsimulated("integrations", "workspace"),
    token: () => unsimulated("integrations", "token"),
    posthog: () => unsimulated("integrations", "posthog"),
    label: () => unsimulated("integrations", "label"),
    test: () => unsimulated("integrations", "test"),
    disconnect: () => unsimulated("integrations", "disconnect"),
    targets: () => unsimulated("integrations", "targets"),
    bindings: () => unsimulated("integrations", "bindings"),
    setupAccount: () => unsimulated("integrations", "setupAccount"),
    denySetup: () => unsimulated("integrations", "denySetup"),
    assign: () => unsimulated("integrations", "assign"),
    revoke: () => unsimulated("integrations", "revoke"),
    toolPackages: () => unsimulated("integrations", "toolPackages"),
    proposeTools: () => unsimulated("integrations", "proposeTools"),
    publishTools: () => unsimulated("integrations", "publishTools"),
    flows: () => unsimulated("integrations", "flows"),
    saveFlow: () => unsimulated("integrations", "saveFlow"),
    controlFlow: () => unsimulated("integrations", "controlFlow"),
    flowInput: () => unsimulated("integrations", "flowInput"),
    history: () => unsimulated("integrations", "history"),
    execution: () => unsimulated("integrations", "execution"),
    review: () => unsimulated("integrations", "review"),
    decide: () => unsimulated("integrations", "decide"),
    syncs: () => unsimulated("integrations", "syncs"),
    schedule: () => unsimulated("integrations", "schedule"),
    change: () => unsimulated("integrations", "change")
  }))
