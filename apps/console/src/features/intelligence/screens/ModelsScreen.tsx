/**
 * Model access and token limits.
 * @stability unstable
 * @since 0.0.1
 */
import { Collection } from "../../../components/Collection.tsx"
import { CollectionSkeleton } from "../../../components/CollectionSkeleton.tsx"
import { PageColumn, PageHeader } from "../../../components/PageHeader.tsx"
import { QueryState } from "../../../components/QueryState.tsx"
import { profilesAtom } from "../atoms/profiles.ts"
import { ModelSetup } from "../components/ModelSetup.tsx"
import { profileList } from "../model/listings.ts"

/**
 * List model profiles with whether their rates are current.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ModelsScreen() {
  return (
    <QueryState atom={profilesAtom} name="model profiles" pending={<CollectionSkeleton />}>
      {(profiles) => {
        const now = Date.now()
        const rows = profiles.map((profile) => ({
          ...profile,
          rates: profile.provider === "ollama"
            ? "Local"
            : !profile.pricing
            ? "Unavailable"
            : profile.pricing.expiresAt && profile.pricing.expiresAt <= now
            ? "Expired"
            : "Available"
        }))
        const byName = new Map(profiles.map((profile) => [profile.name, profile]))

        return (
          <>
            <PageColumn kind="list">
              <PageHeader actions={<ModelSetup />} />
            </PageColumn>
            <Collection
              listing={{
                ...profileList,
                actions: (row) => {
                  const profile = byName.get(String(row.name))

                  return profile && <ModelSetup profile={profile} />
                }
              }}
              rows={rows}
            />
          </>
        )
      }}
    </QueryState>
  )
}
