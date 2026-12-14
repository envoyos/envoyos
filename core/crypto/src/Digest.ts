/**
 * Content digests for server-side storage, deduplication and integrity checks.
 * @stability internal
 * @since 0.0.1
 */
import { createHash } from "node:crypto"

/** @internal */
export function sha256Hex(input: string | Uint8Array) {
  return createHash("sha256").update(input).digest("hex")
}
