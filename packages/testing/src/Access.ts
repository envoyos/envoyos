/**
 * Build schema-checked grants for deterministic access tests.
 * @stability experimental
 * @since 0.0.1
 */
import { Grant, type Operation } from "@envoyos/sdk/Access"
import { Schema } from "effect"

/**
 * Construct a test grant with an exclusive expiry in Unix milliseconds.
 * @stability experimental
 * @category access
 * @since 0.0.1
 */
export function grantUntil(operation: typeof Operation.Type, expiresAt: number) {
  return Schema.decodeUnknownSync(Grant)({ ...operation, expiresAt })
}
