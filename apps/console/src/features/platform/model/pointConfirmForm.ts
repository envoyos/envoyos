/**
 * The typed confirmation before a restore or a restore repair.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

/**
 * The dialog holds the app's slug, typed exactly, so a restore never runs against the wrong app.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export function pointConfirmForm(slug: string) {
  return Schema.Struct({
    confirm: Schema.String.check(
      Schema.makeFilter((text) => text === slug || "Type " + slug + " exactly to confirm.")
    )
  })
}
