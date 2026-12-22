/**
 * The code a device shows when it asks to pair.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

/**
 * A pairing code: four groups of four hexadecimal characters. Lowercase and surrounding spaces are accepted.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const PairingCode = Schema.String.check(Schema.makeFilter((value) =>
  value.trim() === "" ?
    "Enter the pairing code from the device." :
    /^[A-F0-9]{4}(-[A-F0-9]{4}){3}$/.test(value.trim().toUpperCase()) ||
    "Enter the code as four groups of four characters, like 1A2B-3C4D-5E6F-7A8B."
))

/**
 * Pairing values.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const PairingForm = Schema.Struct({ code: PairingCode })
