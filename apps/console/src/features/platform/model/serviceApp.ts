/**
 * Application policy is keyed by installation UUID, while navigation uses the human-readable slug.
 * @stability unstable
 * @since 0.0.1
 */
import { Installed } from "@envoyos/api/Installations"
import { appName } from "@envoyos/react-host/AppLabel"
import { Option, Schema } from "effect"

import { type Entry, keyOf } from "../../../lib/records.ts"

const installation = Schema.decodeUnknownOption(Installed)

/**
 * The slug, policy ID and name of an untyped application row, for screens that still read the legacy page
 * projection. Typed screens read `ApplicationRow` and `policyId` instead.
 * @internal
 */
export function serviceApp(row: Entry) {
  const slug = keyOf(row)
  const installed = Option.getOrUndefined(installation(row.installation))

  return { id: installed?.id ?? slug, slug, name: installed?.name ?? appName(slug), installation: installed }
}
