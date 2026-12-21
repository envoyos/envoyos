/**
 * Host settings and domain moves: plan a configuration change, send it, and step through a domain move.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import type { DomainRequest } from "@envoyos/protocol/Domains"
import type { ConfigurationEdit, ConfigurationRequest } from "@envoyos/protocol/HostProviders"
import { Effect } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"

// A queued host request changes the host report and, once applied, the service checks.
const hostKeys = [...queryKeys.host.invalidate, ...queryKeys.settings.invalidate]

/**
 * Ask the server what a configuration edit would change, without applying it. Needs a fresh sign-in. It writes
 * nothing, so it invalidates nothing.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const planConfiguration = EnvoyosApiClient.runtime.fn<typeof ConfigurationEdit.Type>()((payload) =>
  Effect.gen(function*() {
    const client = yield* EnvoyosApiClient

    return yield* client.installations.planConfiguration({ payload }).pipe(endpointWrite([]))
  })
).pipe(Atom.setIdleTTL(0))

// `submitConfiguration` and `submitDomainStep` post to the same `installations.submit` endpoint. They stay two atoms
// because the host settings form and the domain card are on screen together, and each must show only its own
// pending state and failure.
const submit = Effect.fnUntraced(function*(payload: typeof ConfigurationRequest.Type | DomainRequest) {
  const client = yield* EnvoyosApiClient

  return yield* client.installations.submit({ payload }).pipe(endpointWrite(hostKeys))
})

/**
 * Queue a reviewed configuration change on the host. The host records it under `operation`.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const submitConfiguration = EnvoyosApiClient.runtime.fn<typeof ConfigurationRequest.Type>()(submit).pipe(
  Atom.setIdleTTL(0)
)

/**
 * Queue one step of a domain move on the host. A retried step sends the same `operation`.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const submitDomainStep = EnvoyosApiClient.runtime.fn<DomainRequest>()(submit).pipe(Atom.setIdleTTL(0))

/**
 * Issue the one-time proof that opens the new Home during a domain move. Needs a fresh sign-in.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const domainLink = EnvoyosApiClient.runtime.fn<{ readonly operation: string }>()((payload) =>
  Effect.gen(function*() {
    const client = yield* EnvoyosApiClient

    return yield* client.installations.domainLink({ payload }).pipe(endpointWrite([]))
  })
).pipe(Atom.setIdleTTL(0))
