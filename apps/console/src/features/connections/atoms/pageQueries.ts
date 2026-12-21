/**
 * The connections pages in the shell's page table. Connections routes own their data, so the shell reads none of
 * these on them. Removed in 12.15 with the page table.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect } from "effect"

import { type Projection, rows } from "../../../atoms/context.ts"
import { bindingRow } from "../model/binding.ts"
import { bindingsAtom } from "./bindings.ts"
import { operationsAtom } from "./tools.ts"

/**
 * The page projections. `bindings` and `integrations` still serve the intelligence screens that list grants and
 * operations through the shell.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const connectionsQueries = {
  "accounts": () => Effect.succeed([]),
  "bindings": (_view, get) => get.result(bindingsAtom).pipe(Effect.map((bindings) => rows(bindings.map(bindingRow)))),
  "integrations": (_view, get) => get.result(operationsAtom),
  "executions": () => Effect.succeed([]),
  "webhooks": () => Effect.succeed([])
} satisfies Record<string, Projection>
