/**
 * Versioned preference schemas, allowed scopes and fallback values.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { defaultRetention, RetentionPolicy } from "@envoyos/protocol/Retention"
import { SetupRecord } from "@envoyos/protocol/Setup"
import { Uuid } from "@envoyos/sdk/Identifiers"
import { DateTime, Option, Schema } from "effect"
import { Buffer } from "node:buffer"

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
 * Versioned setting contract with allowed scopes, decoder and fallback. When `version` goes up, `migrate` turns a
 * stored value of an earlier version `from` into the current shape before it is decoded. An override no migration
 * covers, or one of a later version, reads as absent, so the next scope or the fallback applies until it is written
 * again.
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
  readonly schema: Schema.Codec<Schema.Json, unknown>
  readonly fallback: Schema.Json
  readonly kind: "preference" | "flag" | "credential"
  readonly migrate?: (value: Schema.Json, from: number) => Schema.Json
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

/**
 * Largest encoded browser preference value, in bytes.
 *
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const preferenceBytes = 256 * 1024

/**
 * Whether `key` is the browser preference key of `app`. Console and Home store theirs under `system`.
 *
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export function isPreferenceKey(app: string, key: string) {
  if (app === "console" || app === "home") return false

  return app === "system" ? key === "ui.console" || key === "ui.home" : key === "ui." + app
}

/**
 * Returns the versioned browser preference contract for the authenticated application.
 *
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export function preferenceDefinition(app: string, key: string): Definition | undefined {
  if (!isPreferenceKey(app, key)) return
  return {
    key,
    application: app,
    kind: "preference",
    version: 1,
    scopes: app === "system" ? ["owner"] : ["application"],
    fallback: { version: 1, values: {} },
    schema: Schema.Struct({
      version: Schema.Literal(1),
      values: Schema.Record(Schema.String, Schema.Json)
    }).check(
      Schema.makeFilter(({ values }) =>
        Object.keys(values).every((k) =>
          /^[a-zA-Z][a-zA-Z0-9._-]{0,127}$/.test(k) && k !== "constructor" && k !== "prototype"
        ) && Buffer.byteLength(JSON.stringify(values)) <= preferenceBytes
      )
    )
  }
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
 * Built-in preferences, search flags, application credential references, the owner's retention policy and the progress
 * of the first-run setup.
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
    schema: Schema.NullOr(Uuid),
    scopes: ["application"],
    fallback: null
  },
  {
    key: "retention",
    kind: "preference",
    application: "system",
    version: 1,
    schema: RetentionPolicy,
    scopes: ["owner"],
    fallback: defaultRetention
  },
  {
    key: "setup",
    kind: "preference",
    application: "system",
    version: 1,
    schema: SetupRecord,
    scopes: ["owner"],
    fallback: { open: false, dismissed: false, skipped: [], staged: [] }
  }
])
