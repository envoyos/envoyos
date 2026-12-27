/**
 * Which browser each session belongs to and when it was last used, so the owner can recognise and end it.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { CurrentTransaction } from "@envoyos/database/Database"
import { Missing } from "@envoyos/sdk/Errors"
import type { OwnerId } from "@envoyos/sdk/Identifiers"
import { and, eq } from "drizzle-orm"
import { Effect } from "effect"

import { audit, RequestContext } from "./Contract.ts"
import { families, sessions } from "./Schema.ts"

// The first match wins. Every other browser's agent also names Chrome or Safari, so those two come last.
const browsers = [
  [/\bEdg(?:e|A|iOS)?\//, "Edge"],
  [/\bOPR\//, "Opera"],
  [/\bSamsungBrowser\//, "Samsung Internet"],
  [/\b(?:Firefox|FxiOS)\//, "Firefox"],
  [/\b(?:Chrome|CriOS)\//, "Chrome"],
  [/\bSafari\//, "Safari"]
] as const

const systems = [
  [/\biPhone\b/, "iPhone"],
  [/\biPad\b/, "iPad"],
  [/\bAndroid\b/, "Android"],
  [/\bCrOS\b/, "Chromebook"],
  [/\bMac OS X\b/, "Mac"],
  [/\bWindows\b/, "Windows"],
  [/\bLinux\b/, "Linux"]
] as const

/**
 * Names the browser and the kind of device in a `User-Agent` header, or `null` when it names neither.
 *
 * ```ts
 * import { browserName } from "@envoyos/identity/SessionActivity"
 *
 * browserName("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/143.0.0.0 Safari/537.36") // "Chrome on Mac"
 * ```
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export function browserName(agent: string) {
  const browser = browsers.find(([pattern]) => pattern.test(agent))?.[1]
  const system = systems.find(([pattern]) => pattern.test(agent))?.[1]

  return browser && system ? `${browser} on ${system}` : browser ?? system ?? null
}

/**
 * Finds the session behind an app session's token. It does not check the session's expiry, so call it only after the
 * request was authenticated.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const currentSession = Effect.fnUntraced(function*(token: string | undefined) {
  const tx = yield* CurrentTransaction
  if (!token) return undefined

  const [session] = yield* tx.select({ family: sessions.family }).from(sessions)
    .where(eq(sessions.digest, sha256Base64Url(token)))

  return session?.family
})

/**
 * Records that the session behind an app session's token is in use now, in the browser that `agent` names.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const recordUse = Effect.fn("SessionActivity.recordUse")(function*(token: string | undefined, agent: string) {
  const tx = yield* CurrentTransaction
  const { now } = yield* RequestContext

  const session = yield* currentSession(token)
  if (!session) return

  yield* tx.update(families).set({ browser: browserName(agent), used: now }).where(eq(families.id, session))
})

/**
 * Signs one of the owner's sessions out. Its app sessions end with it. Fails with `Missing` when the owner has no such
 * session.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const endSession = Effect.fn("SessionActivity.endSession")(function*(owner: OwnerId, id: string) {
  const tx = yield* CurrentTransaction

  const [ended] = yield* tx.delete(families).where(and(eq(families.id, id), eq(families.subject, owner)))
    .returning({ id: families.id })
  if (!ended) return yield* new Missing()

  yield* audit("terminate", id)
})
