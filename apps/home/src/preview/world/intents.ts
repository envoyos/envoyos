/**
 * The intents slice: items an app of the cast handed to Home, waiting for the owner to pick an app or already sent.
 * @stability unstable
 * @since 0.0.1
 */
import type { Action, Described } from "@envoyos/sdk/Intents"

import type { Cast } from "../cast.ts"

/**
 * One intent. `source` and `handler` are app ids of the cast, and `source` is `home` for text the owner captured in
 * Home. Times are Unix milliseconds.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface PreviewIntent {
  readonly id: string
  readonly source: string
  readonly action: typeof Action.Type
  readonly subject: Described
  readonly expiresAt: number
  readonly sent?: { readonly app: string; readonly handler: string; readonly run: string } | undefined
}

/**
 * The intents slice.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Intents {
  readonly items: ReadonlyArray<PreviewIntent>
}

/**
 * The intent Journal hands over to share a shopping list.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const sharedText = "00000000-0000-4000-8000-000000000401"

/**
 * An intent that expired before the owner picked an app.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const expiredText = "00000000-0000-4000-8000-000000000402"

/**
 * The intents of `cast`: Journal shares a list, once open and once expired. A cast without Journal has none.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const makeIntents = (cast: Cast, now: number): Intents => ({
  items: cast.apps.some((app) => app.id === "journal") ?
    [
      {
        id: sharedText,
        source: "journal",
        action: "share",
        subject: { text: "Milk, eggs, flour and two lemons" },
        expiresAt: now + 10 * 60_000
      },
      { id: expiredText, source: "journal", action: "share", subject: { text: "Call the plumber" }, expiresAt: now - 1 }
    ] :
    []
})
