/**
 * Versioned preference schemas, allowed scopes and fallback values.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { DateTime, Option, Schema } from "effect"

/**
 * Schema for the override levels in descending order of precedence.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const scopes = Schema.Literals(["device", "application", "owner"])

/**
 * The level at which an override applies.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Scope = typeof scopes.Type

/**
 * Versioned setting contract with allowed scopes, decoder and fallback.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Definition {
  readonly key: string
  readonly application: string
  readonly version: number
  readonly scopes: ReadonlyArray<Scope>
  readonly schema: Schema.Codec<unknown>
  readonly fallback: unknown
  readonly kind: "preference" | "flag" | "credential"
}

/**
 * Builds the registry and rejects duplicate keys, invalid scopes and incompatible defaults.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function register(definitions: ReadonlyArray<Definition>): ReadonlyMap<string, Definition> {
  const registry = new Map<string, Definition>()
  for (const definition of definitions) {
    const { key, schema, fallback, version, scopes: permitted } = definition
    if (registry.has(key)) throw new Error("Duplicate setting " + key)
    if (
      !key || !Number.isSafeInteger(version) || version < 1 || !permitted.length || !permitted.every(Schema.is(scopes))
    ) {
      throw new Error("Invalid setting definition " + key)
    }
    if (!Schema.is(schema)(fallback)) throw new Error("Invalid default for " + key)

    registry.set(key, definition)
  }
  return registry
}

const timezone = Schema.NonEmptyString.check(
  Schema.isMaxLength(128),
  Schema.makeFilter((value) => Option.isSome(DateTime.zoneMakeNamed(value)))
)

const searchFlags = {
  application: "system",
  kind: "flag",
  schema: Schema.Boolean,
  scopes: ["owner", "application"],
  version: 1
} as const

/**
 * Built-in preferences, search flags and application credential references.
 *
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const definitions = register([
  {
    key: "timezone",
    kind: "preference",
    application: "system",
    version: 1,
    schema: timezone,
    scopes: ["device", "application", "owner"],
    fallback: "UTC"
  },
  { ...searchFlags, key: "search.enabled", fallback: true },
  { ...searchFlags, key: "search.semantic", fallback: false },
  {
    key: "integration.credential",
    kind: "credential",
    application: "system",
    version: 1,
    schema: Schema.NullOr(Schema.String.check(Schema.isUUID())),
    scopes: ["application"],
    fallback: null
  }
])
