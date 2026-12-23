/// <reference lib="webworker" />

/**
 * Home's service worker. It shows the push alerts Core sends, opens their link when the owner clicks one, and renews
 * the device's push channel when the browser replaces its subscription. It caches nothing and handles no requests.
 * Home registers it at `/sw.js` with a `console` search parameter that holds the Console origin and a `device`
 * parameter that names the device, for example `/sw.js?console=https%3A%2F%2Fconsole.example.com&device=<id>`.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect } from "effect"

import { listen, renewSubscription } from "./features/notifications/model/alerts.ts"

const worker = globalThis as unknown as ServiceWorkerGlobalScope

listen(worker)

worker.addEventListener("pushsubscriptionchange", (event) => {
  // Nothing in a worker can act on a failed renewal. Core disables the channel at its next refused send and tells the
  // owner, so the failure ends here.
  event.waitUntil(
    Effect.runPromise(renewSubscription(worker, event.oldSubscription, event.newSubscription).pipe(Effect.ignore))
  )
})
