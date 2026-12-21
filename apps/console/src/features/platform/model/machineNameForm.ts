/**
 * The owner's display name and icon for one machine.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema, SchemaGetter } from "effect"

import { MachineIcon } from "./machine.ts"

/**
 * What the dialog holds.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const MachineNameValues = Schema.Struct({
  name: Schema.String.check(
    Schema.makeFilter((text) => text.trim() !== "" || "Enter a display name."),
    Schema.makeFilter((text) => text.trim().length <= 80 || "Use 80 characters or fewer.")
  ),
  icon: MachineIcon
})

/**
 * Decode the dialog to the saved identity, with the name trimmed.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const MachineNameForm = MachineNameValues.pipe(
  Schema.decodeTo(Schema.Struct({ name: Schema.NonEmptyString, icon: MachineIcon }), {
    decode: SchemaGetter.transform((values) => ({ name: values.name.trim(), icon: values.icon })),
    encode: SchemaGetter.transform((identity) => identity)
  })
)
