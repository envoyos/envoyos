import { PARSER_VERSION } from "@envoyos/tide-x/ParserVersion"
import { sql } from "drizzle-orm"
import { customType, integer } from "drizzle-orm/pg-core"
import * as DateTime from "effect/DateTime"
import * as Option from "effect/Option"
import * as Schema from "effect/Schema"
import { fromString, fromUUID, toUUID } from "typeid-js"

/**
 * A TypeID (`account_01jd…`) stored as a native `uuid`: compact and indexable in Postgres, readable and type-tagged
 * everywhere else.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const typeId = <const Prefix extends string>(prefix: Prefix) =>
  customType<{ data: `${Prefix}_${string}`; driverData: string }>({
    dataType: () => "uuid",
    toDriver: (value) => toUUID(fromString(value, prefix)),
    fromDriver: (value) => fromUUID(value, prefix) as `${Prefix}_${string}`
  })

/**
 * `timestamptz` read and written as Effect's `DateTime.Utc` (never the driver's string mode, which drops offsets).
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const dateTimeUtc = customType<{ data: DateTime.Utc; driverData: Date | string }>({
  dataType: () => "timestamp with time zone",
  toDriver: (value) => DateTime.toDateUtc(value),
  fromDriver: (value) => DateTime.makeUnsafe(value)
})

/**
 * `jsonb` holding a value of `schema`, written in its canonical JSON form and decoded back on read, so rows carry
 * domain values and no code encodes or decodes them by hand.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const jsonbSchema = <S extends Schema.Codec<any, any, never, never>>(schema: S) => {
  const json = Schema.toCodecJson(schema)
  return customType<{ data: S["Type"]; driverData: unknown }>({
    dataType: () => "jsonb",
    toDriver: (value) => JSON.stringify(Schema.encodeSync(json)(value)),
    // The driver parses jsonb, so a value that is itself a JSON string arrives as plain text: read it as it came, and
    // parse text only when it doesn't decode as it is.
    fromDriver: (value) => {
      const read = Schema.decodeUnknownOption(json)(value)
      if (Option.isSome(read)) return read.value
      return Schema.decodeUnknownSync(json)(typeof value === "string" ? JSON.parse(value) : value)
    }
  })
}

/**
 * A `tsvector` for full-text search, kept by Postgres from other columns (`generatedAlwaysAs`); never written.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const tsvector = customType<{ data: string; driverData: string }>({ dataType: () => "tsvector" })

/**
 * The version of `@envoyos/tide-x`'s parser that wrote a row read from captures: rows written before versions were kept read
 * 1, a new row the current version unless the writer says.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const parserVersion = () => integer("parser_version").notNull().default(1).$defaultFn(() => PARSER_VERSION)

/**
 * When X reported what a row holds, for writers where the latest report wins whatever order captures are parsed in.
 * Rows from before it was kept read the epoch, so any report replaces them.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const reportedAt = (name: string) => dateTimeUtc(name).notNull().default(sql`'epoch'`)
