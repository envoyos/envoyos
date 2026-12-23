/**
 * Portable identities for application-owned records. A reference alone grants no access.
 * @stability unstable
 * @since 0.0.1
 */
import { Option, Schema } from "effect"

import { applicationId } from "./Identifiers.ts"

/**
 * A resource kind, as declared in the provider's manifest `resources`.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const resourceName = Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9_-]{0,63}$/))

/**
 * An application-local record identifier: 1 to 256 characters with no control characters, opaque to Core. The same
 * grammar names a record in a reference, a search projection, an event and an archive, so any record an app can
 * reference it can also index, announce and export.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const RecordId = Schema.NonEmptyString.check(
  Schema.isMaxLength(256),
  Schema.makeFilter((value) => Array.from(value).every((character) => character >= " "))
)

/**
 * A record in an application, keyed by the manifest id so it survives reinstall, restore and archive import. The
 * provider decides who may see it.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Reference = Schema.Struct({ app: applicationId, kind: resourceName, id: RecordId })

/**
 * A pointer to one record of an application.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Reference = typeof Reference.Type

/**
 * A reference fixed to one revision of the record, for archives, caches and live updates.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Pin = Schema.Struct({ ...Reference.fields, revision: Schema.Int.check(Schema.isGreaterThanOrEqualTo(1)) })

/**
 * A pointer to one revision of a record.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Pin = typeof Pin.Type

const scheme = "envoyos://"

/**
 * The text form `envoyos://<app>/<kind>/<id>` for links, markdown and drag and drop. The id is percent-encoded, so it
 * may contain `/`.
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export const format = (reference: Reference): string =>
  scheme + reference.app + "/" + reference.kind + "/" + encodeURIComponent(reference.id)

const decode = Schema.decodeUnknownOption(Reference)

/**
 * Read the text form written by `format`. Returns `None` for any other text, including a valid reference spelled in a
 * different encoding, so each reference has exactly one text form.
 * @stability unstable
 * @category parsing
 * @since 0.0.1
 */
export const parse = (uri: string): Option.Option<Reference> => {
  if (!uri.startsWith(scheme)) return Option.none()

  const parts = uri.slice(scheme.length).split("/")
  if (parts.length !== 3) return Option.none()

  const [app, kind, encoded] = parts
  let id: string
  try {
    id = decodeURIComponent(encoded)
  } catch {
    return Option.none()
  }

  return decode({ app, kind, id }).pipe(Option.filter((reference) => format(reference) === uri))
}
