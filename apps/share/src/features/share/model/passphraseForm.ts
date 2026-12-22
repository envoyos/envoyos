/**
 * The passphrase form's values. The owner's passphrase is optional, and when set it holds 8 to 256 characters.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

/**
 * What the passphrase input holds. Empty means the link has no passphrase.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const PassphraseForm = Schema.Struct({
  passphrase: Schema.String.check(
    Schema.makeFilter((text) =>
      text === "" || text.length >= 8 && text.length <= 256 ||
      "Enter the passphrase from the owner, or leave it empty if you have none."
    )
  )
})
