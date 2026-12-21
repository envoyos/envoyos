/**
 * Text resources that registered apps can share, keyed by app ID.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { CurrentTransaction } from "@envoyos/database/Database"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import { Context, type Effect } from "effect"

/**
 * Reads the current text of one resource in the share transaction, or `undefined` when it no longer exists.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type TextSource = (id: string) => Effect.Effect<string | undefined, EffectDrizzleQueryError, CurrentTransaction>

/**
 * The text sources by app ID. Production registers none, so a text share resolves to nothing. The fixtures layer
 * adds the reference apps.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export const ShareSources = Context.Reference<ReadonlyMap<string, TextSource>>(
  "@envoyos/server/identity/ShareSources",
  {
    defaultValue: () => new Map()
  }
)
