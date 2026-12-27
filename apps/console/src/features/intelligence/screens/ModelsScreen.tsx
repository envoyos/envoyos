/**
 * The owner's models: a smart one, a fast one and every other.
 * @stability unstable
 * @since 0.0.1
 */
import { AppIdentities, appName } from "@envoyos/react-host/AppLabel"
import { useAtomValue } from "@envoyos/react/Runtime"
import { useFormat } from "@envoyos/ui/format-provider"
import { IllustrationCompute } from "@envoyos/ui/illustrations/infrastructure"
import { AsyncResult } from "effect/reactivity"
import { use } from "react"

import { Collection } from "../../../components/Collection.tsx"
import { EmptyState } from "../../../components/EmptyState.tsx"
import { PageColumn } from "../../../components/PageHeader.tsx"
import { QueryState } from "../../../components/QueryState.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { catalogAtom } from "../atoms/catalog.ts"
import { profilesAtom } from "../atoms/profiles.ts"
import { providersAtom } from "../atoms/providers.ts"
import { DefaultModels } from "../components/DefaultModels.tsx"
import { ModelSetup } from "../components/ModelSetup.tsx"
import { ModelsSkeleton } from "../components/ModelsSkeleton.tsx"
import { modelListOrder } from "../model/defaultModels.ts"
import { profileList } from "../model/modelListings.tsx"
import { priceLabel, profilePrice } from "../model/modelPrice.ts"

/**
 * Choose the default models, then list every model with its price and the apps that use it.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ModelsScreen() {
  const format = useFormat()
  const identities = use(AppIdentities)
  const { href } = useScreen()
  const catalog = useAtomValue(catalogAtom)
  const providers = useAtomValue(providersAtom)
  const entries = AsyncResult.isSuccess(catalog) ? catalog.value : []

  return (
    <QueryState atom={profilesAtom} name="models" pending={<ModelsSkeleton />}>
      {(profiles) => {
        const now = Date.now()
        const rows = [...profiles].sort(modelListOrder).map((profile) => ({
          ...profile,
          price: priceLabel(profile.provider, profilePrice(profile, entries), format),
          usedBy: [...new Set(profile.roles?.map(({ app }) => app))].map((app) => ({
            app,
            name: identities.get(app)?.name ?? appName(app)
          })),
          rates: profile.provider === "ollama"
            ? "Local"
            : !profile.pricing
            ? "Unavailable"
            : profile.pricing.expiresAt && profile.pricing.expiresAt <= now
            ? "Expired"
            : "Available"
        }))
        if (!profiles.length && AsyncResult.isSuccess(providers) && !providers.value.length) {
          return (
            <EmptyState
              illustration={<IllustrationCompute />}
              title="Add a provider first"
              body="Then choose which of its models is smart and which is fast."
              action={{ label: "Add a provider", href: href("providers") }}
            />
          )
        }

        const byName = new Map(profiles.map((profile) => [profile.name, profile]))

        return (
          <>
            <PageColumn kind="list" className="pb-3">
              <DefaultModels profiles={profiles} />
            </PageColumn>
            {rows.length > 0 && (
              <Collection
                toolbar={<ModelSetup />}
                listing={{ ...profileList, actions: (row) => <ModelSetup profile={byName.get(row.name)} /> }}
                rows={rows}
              />
            )}
          </>
        )
      }}
    </QueryState>
  )
}
