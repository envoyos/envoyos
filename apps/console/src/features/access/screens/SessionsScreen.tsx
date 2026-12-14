import { ResourceList } from "../../../components/ResourceList.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display } from "../../../lib/records.ts"

/** @stability unstable */
export function SessionsScreen() {
  const { rows } = useScreen()
  if (!rows.length) return <ResourceList />
  const now = Date.now()
  const verified = rows.flatMap((row) => typeof row.verified === "number" ? [row.verified] : [])
  const expiring = rows.flatMap((row) =>
    !row.revoked && typeof row.expires === "number" && row.expires > now ? [row.expires] : []
  )

  const readings = [
    ["Sessions on this page", rows.length.toLocaleString()],
    ["Last verification", display("verified", verified.length ? Math.max(...verified) : undefined)],
    ["Next expiry", display("expires", expiring.length ? Math.min(...expiring) : undefined)]
  ]
  return (
    <ResourceList>
      <dl className="mx-3 mt-4 grid gap-3 rounded-lg border border-hairline bg-panel/60 p-4 @min-[720px]:mx-[22px] @min-[570px]:grid-cols-3">
        {readings.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-fg-muted">{label}</dt>
            <dd className="mt-1 font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </ResourceList>
  )
}
