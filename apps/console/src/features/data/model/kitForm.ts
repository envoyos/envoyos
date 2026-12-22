/**
 * The recovery kit dialog's values and the rules they must meet.
 * @stability unstable
 * @since 0.0.1
 */
import { kitLimit } from "@envoyos/protocol/RecoveryKit"
import { defaultFormatSettings, makeFormat } from "@envoyos/ui/format"
import { Redacted, Schema } from "effect"

// The message is built inside a schema filter, outside React, so it uses the default settings.
const kitSize = makeFormat(defaultFormatSettings).bytes(kitLimit)

const passphrase = Schema.String.check(
  Schema.makeFilter((text) => text.trim().length >= 16 || "Use at least 16 characters."),
  Schema.makeFilter((text) => text.length <= 512 || "Use at most 512 characters.")
)

/**
 * Creating a kit: a passphrase of at least 16 characters, entered twice. It decodes to a redacted passphrase, and a
 * mismatch is an issue on `repeat`.
 *
 * ```ts
 * import { Schema } from "effect"
 * import { KitCreateForm } from "./features/data/model/kitForm.ts"
 *
 * Schema.decodeUnknownExit(KitCreateForm)({ passphrase: "short", repeat: "short" }) // fails on passphrase
 * ```
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const KitCreateForm = Schema.Struct({
  passphrase: Schema.RedactedFromValue(passphrase),
  repeat: Schema.String
}).check(
  Schema.makeFilter(({ passphrase, repeat }) =>
    Redacted.value(passphrase) === repeat || { path: ["repeat"], issue: "Enter the same passphrase twice." }
  )
)

/**
 * Verifying a saved kit: the file, at most `kitLimit` bytes, its passphrase, and the owner's confirmation that the kit
 * is stored away from this host.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const KitVerifyForm = Schema.Struct({
  file: Schema.UndefinedOr(Schema.instanceOf(File)).check(
    Schema.makeFilter((file) =>
      file === undefined
        ? "Choose your saved recovery kit."
        : file.size <= kitLimit || "Choose a kit up to " + kitSize + "."
    )
  ),
  passphrase: Schema.RedactedFromValue(
    Schema.String.check(Schema.makeFilter((text) => text.length > 0 || "Enter the kit’s passphrase."))
  ),
  saved: Schema.Boolean.check(
    Schema.makeFilter((saved) => saved || "Confirm the kit and its passphrase are stored away from this host.")
  )
})
