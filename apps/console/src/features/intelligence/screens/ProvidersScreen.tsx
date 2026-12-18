/**
 * Named AI connections.
 * @stability unstable
 * @since 0.0.1
 */
import { useQuery } from "@envoyos/react/Requests"
import { Collection } from "../../../components/Collection.tsx"
import { CollectionSkeleton } from "../../../components/CollectionSkeleton.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { ProviderSetup } from "../components/ProviderSetup.tsx"

/**
 * Inspect the current revision without disclosing vault references.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ProvidersScreen() {
  const screen = useScreen()
  const { result } = useQuery(screen.operator.list({ ...screen.view, page: "models", before: "", id: "" }))
  const rows = screen.rows.map((row) => {
    const profiles = result._tag === "Success"
      ? result.value.filter((profile) => profile.connection === row.id).map((profile) => String(profile.name))
      : undefined
    return {
      ...row,
      lastUse: row.lastUsedAt,
      rotatedAt: row.rotatedAt,
      linkedProfiles: profiles?.join(", ") || (profiles ? "No profiles" : "—")
    }
  })

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 px-3 pt-4 @min-[720px]:px-[22px]">
        <h2 className="font-semibold">Provider connections</h2>
        <ProviderSetup />
      </div>
      {result._tag === "Initial" && rows.length > 0 ? <CollectionSkeleton /> : <Collection {...screen} rows={rows} />}
    </>
  )
}
