/**
 * Tests staged values with their real provider before the server keeps them.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { ProviderChange } from "@envoyos/protocol/HostProviders"
import { Context, Effect, type FileSystem, type Path } from "effect"
import type { HttpClient } from "effect/http"

import { testChange } from "../../config/ProviderChanges.ts"

/** What a passed test tells the setup: the environment values the change would set. */
interface Tested {
  readonly fields: Readonly<Record<string, string>>
}

/**
 * Runs the test the host agent runs again during the apply. A reference, because the bucket test speaks S3 through its
 * own client, which a test of the setup replaces.
 *
 * @internal
 */
export const ProviderTest = Context.Reference<
  (change: typeof ProviderChange.Type) => Effect.Effect<
    Tested,
    unknown,
    FileSystem.FileSystem | Path.Path | HttpClient.HttpClient
  >
>("@envoyos/server/modules/setup/ProviderTest", { defaultValue: () => testChange })

/**
 * Tests a change with the current {@link ProviderTest}.
 *
 * @internal
 */
export const testProvider = Effect.fnUntraced(function*(change: typeof ProviderChange.Type) {
  const test = yield* ProviderTest

  return yield* test(change)
})
