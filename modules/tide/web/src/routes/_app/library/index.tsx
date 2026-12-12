import { createFileRoute } from "@tanstack/react-router"
import * as Schema from "effect/Schema"
import { useCallback } from "react"
import { scopedAccountsAtom } from "../../../atoms/accounts.ts"
import { type LibrarySearch, LibrarySearch as LibrarySearchSchema } from "../../../features/library/model/search.ts"
import { LibraryScreen } from "../../../features/library/screens/LibraryScreen.tsx"
import { preload } from "../../../lib/atomRegistry.ts"
import { pageTitle } from "../../../lib/documentHead.ts"

export const Route = createFileRoute("/_app/library/")({
  validateSearch: Schema.toStandardSchemaV1(LibrarySearchSchema),
  head: () => ({ meta: [{ title: pageTitle("Library") }] }),
  loader: () => preload([scopedAccountsAtom]),
  component: LibraryRoute
})

// The search and filters replace the history entry, so Back leaves the library rather than stepping through them.
function LibraryRoute() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const change = useCallback((next: LibrarySearch) => void navigate({ search: next, replace: true }), [navigate])
  return <LibraryScreen search={search} onSearch={change} />
}
