/**
 * The owner's AI providers and their keys.
 * @stability unstable
 * @since 0.0.1
 */
import { useSetup } from "@envoyos/react-host/setup/Save"
import { useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { PlusIcon } from "@envoyos/ui/icons"
import { IllustrationCompute } from "@envoyos/ui/illustrations/infrastructure"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { Collection } from "../../../components/Collection.tsx"
import { CollectionSkeleton } from "../../../components/CollectionSkeleton.tsx"
import { EmptyState } from "../../../components/EmptyState.tsx"
import { QueryState } from "../../../components/QueryState.tsx"
import { StepDialog } from "../../settings/components/StepDialog.tsx"
import { stepTarget } from "../../settings/model/serviceRows.ts"
import { profilesAtom } from "../atoms/profiles.ts"
import { providersAtom } from "../atoms/providers.ts"
import { AddProvider } from "../components/AddProvider.tsx"
import { ProviderActions } from "../components/ProviderActions.tsx"
import { providerList } from "../model/modelListings.tsx"

const aiStep = stepTarget("ai")

// The first provider goes through the setup's AI step, which also picks its models, so one key is enough to use AI.
function FirstProviderDialog({ close }: { close: () => void }) {
  return <StepDialog setup={useSetup()} target={aiStep} close={close} />
}

/**
 * List provider keys without their secrets. The models of each fill in once they load.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ProvidersScreen() {
  const profiles = useAtomValue(profilesAtom)
  // Held here, because the empty list leaves once the provider is saved and the dialog still shows what it set up.
  const [first, setFirst] = useState(false)

  return (
    <>
      <QueryState atom={providersAtom} name="providers" pending={<CollectionSkeleton />}>
        {(connections) => {
          if (!connections.length) {
            return (
              <EmptyState
                illustration={<IllustrationCompute />}
                title="Add your first AI provider"
                body="Pick one, paste its key, and your apps can use AI."
                actions={
                  <Button size="sm" onClick={() => setFirst(true)}>
                    <PlusIcon size={14} />Add provider
                  </Button>
                }
              />
            )
          }

          const saved = AsyncResult.isSuccess(profiles) ? profiles.value : undefined
          const byId = new Map(connections.map((connection) => [connection.id, connection]))

          return (
            <Collection
              action={<AddProvider taken={connections.map(({ name }) => name)} />}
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
      {first && <FirstProviderDialog close={() => setFirst(false)} />}
    </>
  )
}
