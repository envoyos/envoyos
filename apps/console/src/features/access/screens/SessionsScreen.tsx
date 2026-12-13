import { ResourceList } from "../../../components/ResourceList.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display } from "../../../lib/records.ts"

/** @stability unstable */
export function SessionsScreen() {
  const { rows } = useScreen()
  if (!rows.length) return <ResourceList />
  const readings = [
    ["Sessions on this page", rows.length.toLocaleString()],
    ["Last verification", display("verified", Math.max(...rows.map((row) => Number(row.verified))))],
    ["Next expiry", display("expires", Math.min(...rows.map((row) => Number(row.expires))))]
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
