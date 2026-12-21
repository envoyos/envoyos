/**
 * Application policy is keyed by installation UUID, while navigation uses the human-readable slug.
 * @stability unstable
 * @since 0.0.1
 */
import { Installed } from "@envoyos/api/Installations"
import { appName } from "@envoyos/react-host/AppLabel"
import { Schema } from "effect"

import { type Entry, keyOf } from "../../../lib/records.ts"

/** @internal */
export function serviceApp(row: Entry) {
  const slug = keyOf(row)
  const installation = Schema.is(Installed)(row.installation) ? row.installation : undefined

  return { id: installation?.id ?? slug, slug, name: installation?.name ?? appName(slug), installation }
}
