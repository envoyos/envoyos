/**
 * Search providers that registered apps add to the built-in sources, keyed by app ID.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Provider } from "@envoyos/search/Providers"
import { Context } from "effect"

/**
 * The extra providers by app ID. Production registers none. The fixtures layer adds the reference apps' items and
 * demo notes.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export const SearchSources = Context.Reference<ReadonlyMap<string, ReadonlyArray<Provider>>>(
  "@envoyos/server/workspace/SearchSources",
  { defaultValue: () => new Map() }
)
