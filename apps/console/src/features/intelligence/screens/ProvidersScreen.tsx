/**
 * The owner's AI providers and their keys.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomValue } from "@envoyos/react/Runtime"
import { IllustrationCompute } from "@envoyos/ui/illustrations/infrastructure"
import { AsyncResult } from "effect/reactivity"

import { Collection } from "../../../components/Collection.tsx"
import { CollectionSkeleton } from "../../../components/CollectionSkeleton.tsx"
import { EmptyState } from "../../../components/EmptyState.tsx"
import { QueryState } from "../../../components/QueryState.tsx"
import { profilesAtom } from "../atoms/profiles.ts"
import { providersAtom } from "../atoms/providers.ts"
import { AddProvider } from "../components/AddProvider.tsx"
import { ProviderActions } from "../components/ProviderActions.tsx"
import { providerList } from "../model/modelListings.tsx"

/**
 * List provider keys without their secrets. The models of each fill in once they load.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ProvidersScreen() {
  const profiles = useAtomValue(profilesAtom)

  return (
    <QueryState atom={providersAtom} name="providers" pending={<CollectionSkeleton />}>
      {(connections) => {
        if (!connections.length) {
          return (
            <EmptyState
              illustration={<IllustrationCompute />}
              title="Add your first AI provider"
              body="Pick one, paste its key, and your apps can use AI."
              actions={<AddProvider taken={[]} />}
            />
          )
        }

        const saved = AsyncResult.isSuccess(profiles) ? profiles.value : undefined
        const byId = new Map(connections.map((connection) => [connection.id, connection]))

        return (
          <Collection
            toolbar={<AddProvider taken={connections.map(({ name }) => name)} />}
            listing={{
              ...providerList,
              actions: (row) => {
                const connection = byId.get(row.id)

                return connection && <ProviderActions connection={connection} />
              }
            }}
            rows={connections.map((connection) => ({
              ...connection,
              created: connection.createdAt,
              lastUse: connection.lastUsedAt,
              models: saved?.filter((profile) => profile.connection === connection.id).map(({ name }) => name)
            }))}
          />
        )
      }}
    </QueryState>
  )
}
