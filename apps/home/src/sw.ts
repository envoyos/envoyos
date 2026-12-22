/// <reference lib="webworker" />

/**
 * Home's service worker. It shows the push alerts Core sends and opens their link when the owner clicks one. It caches
 * nothing and handles no requests. Home registers it at `/sw.js` with a `console` search parameter that holds the
 * Console origin, for example `/sw.js?console=https%3A%2F%2Fconsole.example.com`.
 * @stability unstable
 * @since 0.0.1
 */
import { listen } from "./features/notifications/model/alerts.ts"

listen(globalThis as unknown as ServiceWorkerGlobalScope)
