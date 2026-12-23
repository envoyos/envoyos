/**
 * This browser's push support, on its own so sign-out can end the subscription without loading the push settings.
 * @stability unstable
 * @since 0.0.1
 */
import { Atom } from "effect/reactivity"

import { browserPush, type PushDevice } from "../model/pushDevice.ts"

/**
 * The browser's push support. A preview replaces it with a simulated device.
 * @stability unstable
 * @category transport
 * @since 0.0.1
 */
export const pushDeviceAtom = Atom.make<PushDevice>(browserPush).pipe(Atom.keepAlive)
