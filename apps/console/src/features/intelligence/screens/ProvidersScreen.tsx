/**
 * Named AI connections.
 * @stability unstable
 * @since 0.0.1
 */
import { useQuery } from "@envoyos/react/Requests"
import { Collection } from "../../../components/Collection.tsx"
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
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5">
        <h2 className="font-semibold">Provider connections</h2>
        <ProviderSetup />
      </div>
      <p className="px-5 pt-2 text-xs text-fg-muted">
        <a className="underline" href={screen.href("ai-access")}>Model access</a>{" "}
        guides you through connections, profiles, budgets and testing each app’s roles.
      </p>
      <Collection {...screen} rows={rows} />
    </>
  )
}
