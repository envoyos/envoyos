/**
 * Home's preview for one tab: the store over the scenario's world, the in-page server, the software authenticator
 * with the scenario's passkeys, a simulated push device, and the seams Home's registry reads. Nothing else in Home branches on preview.
 * @stability unstable
 * @since 0.0.1
 */
import { apiConnectionAtom } from "@envoyos/client/Connection"
import * as Endpoint from "@envoyos/client/Endpoint"
import * as Activation from "@envoyos/preview/Activation"
import * as Live from "@envoyos/preview/Live"
import * as Network from "@envoyos/preview/Network"
import * as PanelAtoms from "@envoyos/preview/PanelAtoms"
import * as Passkeys from "@envoyos/preview/Passkeys"
import * as Store from "@envoyos/preview/Store"
import * as Transport from "@envoyos/preview/Transport"
import { liveSourceAtom } from "@envoyos/react/Live"
import { Effect, Layer, Option, Schema } from "effect"
import { KeyValueStore } from "effect/persistence"
import type { AtomRegistry } from "effect/reactivity"

import { credentialsAtom, identityTransportAtom } from "../features/account/atoms/identity.ts"
import { isCreationOptions, isRequestOptions } from "../features/account/atoms/passkeys.ts"
import { CeremonyCancelled, PasskeyRequired } from "../features/account/model/accountErrors.ts"
import { pushDeviceAtom } from "../features/notifications/atoms/device.ts"
import { accountActions } from "./actions/account.ts"
import { activityActions } from "./actions/activity.ts"
import { desktopActions } from "./actions/desktop.ts"
import { intentActions } from "./actions/intents.ts"
import { notificationActions } from "./actions/notifications.ts"
import { setupActions } from "./actions/setup.ts"
import { areaLabels, HomeApi } from "./api.ts"
import { castOf } from "./cast.ts"
import { previewPush } from "./device.ts"
import { previewApp, type Scenario, scenarios } from "./scenarios.ts"
import { sessions } from "./server/security.ts"
import { server } from "./server/server.ts"
import { seededPasskeys } from "./world/passkeys.ts"
import { makeWorld } from "./world/World.ts"

/**
 * Every action the store replays.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const actions = [
  ...accountActions,
  ...desktopActions,
  ...intentActions,
  ...activityActions,
  ...notificationActions,
  ...setupActions
]

/**
 * The store of `scenario`. A scenario with an owner starts signed in as the owner; a fresh install starts signed out.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const store = (scenario: Scenario, options: { readonly now?: number | undefined } = {}) =>
  Store.layer({
    app: previewApp,
    scenario,
    world: (now) => makeWorld(castOf(scenario), now),
    actions,
    session: castOf(scenario).owner ? "owner" : "signedOut",
    now: options.now
  })

// The authenticator keeps its credentials per tab. The scenario's own are added once, for this page's host.
const seed = (scenario: Scenario, origin: string) =>
  Layer.effectDiscard(
    Effect.gen(function*() {
      const storage = KeyValueStore.prefix(yield* KeyValueStore.KeyValueStore, Store.storagePrefix(previewApp))
      const keyring = KeyValueStore.toSchemaStore(storage, Schema.Array(Passkeys.SoftCredential))
      const held = Option.getOrElse(yield* keyring.get("passkeys"), () => [])
      const rpId = new URL(origin).hostname
      const missing = seededPasskeys(castOf(scenario))
        .map(({ credential }) => ({ ...credential, rpId }))
        .filter((credential) => !held.some((candidate) => candidate.id === credential.id))

      if (missing.length > 0) yield* keyring.set("passkeys", [...held, ...missing])
    }).pipe(Effect.catch((error) => Effect.logWarning("Preview could not add its passkeys", error)))
  )

/**
 * The preview of `scenario` for a page on `origin`, over the storage the caller provides: session storage in the
 * browser, memory in tests.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const preview = (
  scenario: Scenario,
  options: { readonly origin: string; readonly now?: number | undefined; readonly delay?: number | undefined }
) =>
  Layer.mergeAll(
    Transport.layer(HomeApi, server(options.origin)),
    Passkeys.layer({ origin: options.origin, delay: options.delay }).pipe(
      Layer.provide(seed(scenario, options.origin))
    ),
    Activation.layer({ app: previewApp, scenario, scenarios })
  ).pipe(Layer.provideMerge(store(scenario, options)))

/**
 * Give Home's registry the preview's API connection, live stream, identity transport, passkey prompt and push device,
 * and return what the panel needs.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const install = Effect.fnUntraced(function*(registry: AtomRegistry.AtomRegistry) {
  const { fetch } = yield* Transport.Transport
  const passkeys = yield* Passkeys.Passkeys
  const refused = (error: Passkeys.PasskeyError) =>
    error.name === "NotAllowedError" ? new CeremonyCancelled() : new PasskeyRequired()

  registry.set(apiConnectionAtom, { _tag: "Preview", fetch })
  registry.set(liveSourceAtom, yield* Live.source)
  registry.set(identityTransportAtom, Endpoint.layerFetch(fetch))
  registry.set(pushDeviceAtom, previewPush())
  const credentialJson = Effect.flatMap((credential: unknown) =>
    Schema.decodeUnknownEffect(Schema.Json)(credential).pipe(Effect.mapError(() => new PasskeyRequired()))
  )

  registry.set(credentialsAtom, {
    create: (options) =>
      isCreationOptions(options)
        ? passkeys.create(options).pipe(Effect.mapError(refused), credentialJson)
        : Effect.fail(new PasskeyRequired()),
    get: (options) =>
      isRequestOptions(options)
        ? passkeys.get(options).pipe(Effect.mapError(refused), credentialJson)
        : Effect.fail(new PasskeyRequired())
  })

  return yield* PanelAtoms.connect({ areas: Network.areas(HomeApi, areaLabels), sessions })
})
