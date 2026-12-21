/**
 * Named AI connections.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomValue } from "@envoyos/react/Runtime"
import { AsyncResult } from "effect/reactivity"

import { Collection } from "../../../components/Collection.tsx"
import { CollectionSkeleton } from "../../../components/CollectionSkeleton.tsx"
import { QueryState } from "../../../components/QueryState.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { profilesAtom } from "../atoms/profiles.ts"
import { providersAtom } from "../atoms/providers.ts"
import { AddProvider, ProviderActions } from "../components/ProviderSetup.tsx"
import { RowActionsContext } from "../components/RowActions.tsx"

/**
 * List provider keys without their secrets. Linked profiles fill in once profiles load.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ProvidersScreen() {
  const screen = useScreen()
  const profiles = useAtomValue(profilesAtom)

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 px-3 pt-4 @min-[720px]:px-[22px]">
        <h2 className="font-semibold">Provider connections</h2>
        <AddProvider />
      </div>
      <QueryState atom={providersAtom} name="provider connections" pending={<CollectionSkeleton />}>
        {(connections) => {
          const linked = AsyncResult.isSuccess(profiles) ? profiles.value : undefined
          const rows = connections.map((connection) => {
            const names = linked?.filter((profile) => profile.connection === connection.id).map(({ name }) => name)

            return {
              ...connection,
              lastUse: connection.lastUsedAt,
              linkedProfiles: names?.join(", ") || (names ? "No profiles" : "—")
            }
          })
          const byId = new Map(connections.map((connection) => [connection.id, connection]))

          return (
            <RowActionsContext
              value={(row) => {
                const connection = byId.get(String(row.id))

                return connection && <ProviderActions connection={connection} />
              }}
            >
              <Collection {...screen} rows={rows} />
            </RowActionsContext>
          )
        }}
      </QueryState>
    </>
  )
}
