/**
 * Owner-readable backup evidence. The offline archive and decryption material stay private.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

/**
 * Stable measurements shared by the owner dashboard and the operator.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const recoverySummary = Schema.Record(Schema.String, Schema.Number)
