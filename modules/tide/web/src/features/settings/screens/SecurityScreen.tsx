import { accountUrl } from "../../../lib/api/origins.ts"
import { SecurityLogCard } from "../components/SecurityLogCard.tsx"

export function SecurityScreen() {
  return (
    <div className="grid gap-5">
      <a className="text-accent hover:underline" href={accountUrl}>Manage passkeys and sessions in workspace</a>
      <SecurityLogCard />
    </div>
  )
}
