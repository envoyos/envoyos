/**
 * Push notifications on this device: whether this browser is registered, and the writes that register it, send a test
 * and remove it. Registration goes through Home's own system routes, so Core records Home's origin for the channel.
 * @stability unstable
 * @since 0.0.1
 */
import { notifications, systemPush } from "@envoyos/api/Notifications"
import * as Connection from "@envoyos/client/Connection"
import * as Endpoint from "@envoyos/client/Endpoint"
import { Effect, Option } from "effect"
import { Atom } from "effect/reactivity"

import { browserPush, deviceId, deviceLabel, type PushDevice } from "../model/pushDevice.ts"

// The typed operator client would add every API group to this panel's chunk.
const readKey = Endpoint.make(systemPush.endpoints.key, { baseUrl: "" })
const register = Endpoint.make(systemPush.endpoints.subscribe, { baseUrl: "" })
const readChannels = Endpoint.make(notifications.endpoints.channels, { baseUrl: "" })
const sendTest = Endpoint.make(notifications.endpoints.test, { baseUrl: "" })
const disable = Endpoint.make(notifications.endpoints.disable, { baseUrl: "" })

/**
 * The browser's push support. A preview replaces it with a simulated device.
 * @stability unstable
 * @category transport
 * @since 0.0.1
 */
export const pushDeviceAtom = Atom.make<PushDevice>(browserPush).pipe(Atom.keepAlive)

/**
 * This device's push state. `On` needs both a subscription in this browser and an enabled channel for this device in
 * Core. Turning push on again replaces the channel Core holds for this device.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const devicePushAtom = Connection.runtime.atom((get) =>
  Effect.gen(function*() {
    const device = get(pushDeviceAtom)
    if (!device.supported) return { _tag: "Unsupported" } as const

    const [subscription, channels] = yield* Effect.all([device.current, Endpoint.declared(readChannels({}))], {
      concurrency: 2
    })
    const id = deviceId()
    const channel = channels.find((row) => row.kind === "push" && row.device === id && row.disabled === null)

    return Option.isSome(subscription) && channel ? { _tag: "On", channel } as const : { _tag: "Off" } as const
  })
).pipe(Atom.setIdleTTL(0))

/**
 * Subscribe this browser and register it with Core. Run it from a click: the permission prompt needs the gesture.
 * A stale owner session fails `FreshSignInRequired`, and a workspace without web push fails `Unavailable`.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const enablePushAtom = Connection.runtime.fn<void>()((_, get) =>
  Effect.gen(function*() {
    const device = get(pushDeviceAtom)

    yield* device.allow

    const { publicKey } = yield* Endpoint.declared(readKey({}))
    const subscription = yield* device.subscribe(publicKey)

    yield* Endpoint.declared(register({
      payload: { label: deviceLabel(), destination: { kind: "push", device: deviceId(), ...subscription } }
    }))

    get.refresh(devicePushAtom)
  })
).pipe(Atom.setIdleTTL(0))

/**
 * End this browser's subscription and disable its channel in Core, if it has one.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const disablePushAtom = Connection.runtime.fn<{ readonly channel: string | undefined }>()(({ channel }, get) =>
  Effect.gen(function*() {
    yield* get(pushDeviceAtom).unsubscribe

    if (channel) yield* Endpoint.declared(disable({ params: { id: channel } }))

    get.refresh(devicePushAtom)
  })
).pipe(Atom.setIdleTTL(0))

/**
 * Send a sample alert through the owner's delivery rules. It reaches this device only if a rule includes push.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const testPushAtom = Connection.runtime.fn<void>()(() => Endpoint.declared(sendTest({}))).pipe(
  Atom.setIdleTTL(0)
)
