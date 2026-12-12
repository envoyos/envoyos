/**
 * Pairing a device with a one-time code: Settings makes the code for a name and scopes, the device types it in, and
 * gets its token. A code is eight characters from an alphabet without 0, 1, O and I, shown as `ABCD-2345`.
 *
 * @since 0.0.1
 */
import type * as Option from "effect/Option"
import * as Schema from "effect/Schema"

/**
 * How long a pairing code works, in minutes.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const PAIRING_MINUTES = 10

/**
 * The characters a pairing code is made of: capitals and digits, without 0, 1, O and I, which read alike.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const PAIRING_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

/**
 * A pairing code as stored and sent: eight characters of {@link PAIRING_ALPHABET}, no dash.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const PairingCode = Schema.String.check(Schema.isPattern(/^[A-HJ-NP-Z2-9]{8}$/)).pipe(
  Schema.brand("PairingCode"),
  Schema.annotate({ identifier: "@envoyos/tide-domain/devices/Pairing/PairingCode" })
)

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type PairingCode = typeof PairingCode.Type

/**
 * A code as people read it: two groups of four, joined by a dash.
 *
 * **Example** (A code)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { formatPairingCode, type PairingCode } from "@envoyos/tide-domain/devices/Pairing"
 *
 * assert.strictEqual(formatPairingCode("ABCD2345" as PairingCode), "ABCD-2345")
 * ```
 *
 * @stability unstable
 * @category rendering
 * @since 0.0.1
 */
export const formatPairingCode = (code: PairingCode): string => `${code.slice(0, 4)}-${code.slice(4)}`

/**
 * The code someone typed, read leniently: any case, with or without the dash and spaces. Nothing when it isn't a
 * code.
 *
 * **Example** (Typed in lower case with the dash)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import * as Option from "effect/Option"
 * import { pairingCodeOf } from "@envoyos/tide-domain/devices/Pairing"
 *
 * assert.deepStrictEqual(pairingCodeOf(" abcd-2345 "), Option.some("ABCD2345"))
 * ```
 *
 * @stability unstable
 * @category parsing
 * @since 0.0.1
 */
export const pairingCodeOf = (typed: string): Option.Option<PairingCode> =>
  Schema.decodeUnknownOption(PairingCode)(typed.replace(/[\s-]/g, "").toUpperCase())

/**
 * A code just made: shown in Settings until it is used or `expiresAt` passes.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class Pairing extends Schema.Class<Pairing>("@envoyos/tide-domain/devices/Pairing/Pairing")({
  code: PairingCode,
  expiresAt: Schema.DateTimeUtc
}) {}

/**
 * A new code from 40 random bits, one character of {@link PAIRING_ALPHABET} per 5 bits.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const pairingCodeFrom = (random: Uint8Array): PairingCode => {
  let bits = BigInt("0")
  for (const byte of random.slice(0, 5)) bits = (bits << BigInt("8")) | BigInt(byte)
  let code = ""
  for (let i = 0; i < 8; i++) code += PAIRING_ALPHABET[Number((bits >> BigInt(35 - i * 5)) & BigInt("31"))]
  return code as PairingCode
}
