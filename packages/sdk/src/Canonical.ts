/**
 * Canonical JSON, the one byte form EnvoyOS hashes and signs JSON in: object keys sorted recursively by UTF-16 code
 * unit, no whitespace and arrays kept in order. Contract digests, manifest digests and archive digests all hash it.
 * @stability unstable
 * @since 0.0.1
 */
import type { Schema } from "effect"

const sorted = (value: Schema.Json): Schema.Json => {
  if (Array.isArray(value)) return value.map(sorted)
  if (value === null || typeof value !== "object") return value

  const entries = Object.entries(value).sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)

  return Object.fromEntries(entries.map(([key, item]) => [key, sorted(item)]))
}

/**
 * The canonical JSON of `value`. Two values that differ only in key order give the same text.
 * @stability unstable
 * @category encoding
 * @since 0.0.1
 */
export const canonical = (value: Schema.Json): string => JSON.stringify(sorted(value))
