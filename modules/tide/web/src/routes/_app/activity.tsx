import { createFileRoute } from "@tanstack/react-router"
import * as Schema from "effect/Schema"
import { useCallback } from "react"
import { scopedAccountsAtom } from "../../atoms/accounts.ts"
import { settingsAtom } from "../../atoms/settings.ts"
import { type ActivitySearch, ActivitySearch as ActivitySearchSchema } from "../../features/activity/model/search.ts"
import { ActivityScreen } from "../../features/activity/screens/ActivityScreen.tsx"
import { preload } from "../../lib/atomRegistry.ts"
import { pageTitle } from "../../lib/documentHead.ts"

export const Route = createFileRoute("/_app/activity")({
  validateSearch: Schema.toStandardSchemaV1(ActivitySearchSchema),
  head: () => ({ meta: [{ title: pageTitle("Activity") }] }),
  loader: () => preload([scopedAccountsAtom, settingsAtom]),
  component: ActivityRoute
})

// Views and filters replace the history entry, so Back leaves the screen rather than stepping through them.
function ActivityRoute() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const change = useCallback((next: ActivitySearch) => void navigate({ search: next, replace: true }), [navigate])
  return <ActivityScreen search={search} onSearch={change} />
}
