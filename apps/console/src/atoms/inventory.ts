/**
 * Inventory projections for the current route.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Atom } from "effect/reactivity"

import type { Projection } from "./context.ts"

/**
 * Page through inventory shared by access and storage screens.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export function inventoryProjection(
  section: "storage" | "uploads" | "devices" | "sessions" | "audit" | "shares" | "guests" | "credentials"
): Projection {
  const inventoryAtom = Atom.family((before: string) =>
    EnvoyosApiClient.query("dashboard", "inventory", {
      params: { section },
      query: before ? { before } : {},
      reactivityKeys: queryKeys.inventory.list
    })
  )

  return ({ before }, get) => get.result(inventoryAtom(before))
}
