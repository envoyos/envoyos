/**
 * Application policy is keyed by installation UUID, while navigation uses the human-readable slug.
 * @stability unstable
 * @since 0.0.1
 */
import { Installed } from "@envoyos/api/Installations"
import { appName } from "@envoyos/react-host/AppLabel"
import { Option, Schema } from "effect"

import { type DisplayRecord, keyOf } from "../../../lib/displayRecord.ts"

const installation = Schema.decodeUnknownOption(Installed)

/**
 * The slug, policy ID and name of an application row. An installed app is named by its installation UUID, and a
 * static app, or a row whose installation does not decode, by its slug.
 * @internal
 */
export function serviceApp(row: DisplayRecord) {
  const slug = keyOf(row)
  const installed = Option.getOrUndefined(installation(row.installation))

  return { id: installed?.id ?? slug, slug, name: installed?.name ?? appName(slug), installation: installed }
}
