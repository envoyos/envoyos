import { createFileRoute } from "@tanstack/react-router"
import { useCallback } from "react"
import { scopedAccountsAtom } from "../../atoms/accounts.ts"
import { settingsAtom } from "../../atoms/settings.ts"
import { type CalendarSearch, calendarSearch } from "../../features/calendar/model/calendar.ts"
import { CalendarScreen } from "../../features/calendar/screens/CalendarScreen.tsx"
import { preload } from "../../lib/atomRegistry.ts"
import { pageTitle } from "../../lib/documentHead.ts"

export const Route = createFileRoute("/_app/calendar")({
  validateSearch: calendarSearch,
  head: () => ({ meta: [{ title: pageTitle("Calendar") }] }),
  loader: () => preload([scopedAccountsAtom, settingsAtom]),
  component: CalendarRoute
})

// Moving between weeks or views replaces the entry: the back button leaves the calendar instead of stepping weeks.
function CalendarRoute() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const onSearch = useCallback((next: CalendarSearch) => navigate({ search: next, replace: true }), [navigate])
  return <CalendarScreen search={search} onSearch={onSearch} />
}
