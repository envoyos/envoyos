/**
 * Model access and token limits.
 * @stability unstable
 * @since 0.0.1
 */
import { profile } from "@envoyos/protocol/ai/Profiles"
import { Schema } from "effect"

import { Collection } from "../../../components/Collection.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"

/**
 * Inspect the current revision without disclosing vault references.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ModelsScreen() {
  const screen = useScreen()
  const rows = screen.rows.map((item) => {
    if (!Schema.is(profile)(item)) return item
    const rates = item.provider === "ollama" ? "Local" : !item.pricing ?
      "Unavailable" :
      item.pricing.expiresAt && item.pricing.expiresAt <= Date.now()
      ? "Expired"
      : "Available"

    return { ...item, rates }
  })

  return <Collection {...screen} rows={rows} />
}
