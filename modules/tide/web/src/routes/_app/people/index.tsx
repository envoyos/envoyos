import { createFileRoute } from "@tanstack/react-router"
import * as Schema from "effect/Schema"
import { useCallback } from "react"
import { scopedAccountsAtom } from "../../../atoms/accounts.ts"
import { type PeopleSearch, PeopleSearch as PeopleSearchSchema } from "../../../features/people/model/lists.ts"
import { PeopleScreen } from "../../../features/people/screens/PeopleScreen.tsx"
import { preload } from "../../../lib/atomRegistry.ts"
import { pageTitle } from "../../../lib/documentHead.ts"

export const Route = createFileRoute("/_app/people/")({
  validateSearch: Schema.toStandardSchemaV1(PeopleSearchSchema),
  head: () => ({ meta: [{ title: pageTitle("People") }] }),
  loader: () => preload([scopedAccountsAtom]),
  component: PeopleRoute
})

// Lists and searches replace the history entry, so Back leaves the screen rather than stepping through them.
function PeopleRoute() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const change = useCallback((next: PeopleSearch) => void navigate({ search: next, replace: true }), [navigate])
  return <PeopleScreen search={search} onSearch={change} />
}
