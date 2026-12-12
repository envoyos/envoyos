import { createFileRoute } from "@tanstack/react-router"
import { useCallback } from "react"
import { accountsAtom } from "../../../atoms/accounts.ts"
import { memoryListAtom } from "../../../atoms/memory.ts"
import { type MemorySearch, memorySearchOf } from "../../../features/memory/model/filters.ts"
import { MemoryScreen } from "../../../features/memory/screens/MemoryScreen.tsx"
import { preload } from "../../../lib/atomRegistry.ts"
import { pageTitle } from "../../../lib/documentHead.ts"

const CURRENT = {}

export const Route = createFileRoute("/_app/settings/memory")({
  validateSearch: memorySearchOf,
  head: () => ({ meta: [{ title: pageTitle("Memory") }] }),
  loader: () => preload([accountsAtom, memoryListAtom(CURRENT)]),
  component: MemoryRoute
})

// Filters replace the history entry, so Back leaves Memory rather than stepping through them.
function MemoryRoute() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const change = useCallback((next: MemorySearch) => void navigate({ search: next, replace: true }), [navigate])
  return <MemoryScreen search={search} onSearch={change} />
}
