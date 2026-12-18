/**
 * Model access and token limits.
 * @stability unstable
 * @since 0.0.1
 */
import { profile } from "@envoyos/protocol/AI"
import { Schema } from "effect"

import { Collection } from "../../../components/Collection.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { ModelSetup } from "../components/ModelSetup.tsx"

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

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5">
        <h2 className="font-semibold">Model profiles</h2>
        <ModelSetup />
      </div>
      <p className="px-5 pt-2 text-xs text-fg-muted">
        <a className="underline" href={screen.href("ai-access")}>Model access</a>{" "}
        guides you through connections, profiles, budgets and testing each app’s roles.
      </p>
      <Collection {...screen} rows={rows} />
    </>
  )
}
