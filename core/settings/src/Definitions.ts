import { DateTime, Option, Schema } from "effect"

export const scopes = Schema.Literals(["device", "application", "owner"])
export type Scope = typeof scopes.Type

export interface Definition {
  readonly key: string
  readonly application: string
  readonly version: number
  readonly scopes: ReadonlyArray<Scope>
  readonly schema: Schema.Codec<unknown>
  readonly fallback: unknown
  readonly kind: "preference" | "flag" | "credential"
}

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
