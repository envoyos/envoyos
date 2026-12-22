/**
 * The typed confirmation before an action that cannot be undone on one app.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

/**
 * The dialog holds the app's slug, typed exactly, so a restore or a permanent delete never runs against the wrong
 * app.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export function slugConfirmForm(slug: string) {
  return Schema.Struct({
    confirm: Schema.String.check(
      Schema.makeFilter((text) => text === slug || "Type " + slug + " exactly to confirm.")
    )
  })
}
