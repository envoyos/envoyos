import { useAtomValue } from "@effect/atom-react/Hooks"
import { createFileRoute } from "@tanstack/react-router"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Schema from "effect/Schema"
import { useMemo } from "react"
import { accountsAtom } from "../../../atoms/accounts.ts"
import { personAtom } from "../../../atoms/people.ts"
import { MemorySection } from "../../../features/memory/components/MemorySection.tsx"
import { PeopleSearch } from "../../../features/people/model/lists.ts"
import { PersonScreen } from "../../../features/people/screens/PersonScreen.tsx"
import { preload } from "../../../lib/atomRegistry.ts"
import { pageTitle } from "../../../lib/documentHead.ts"

export const Route = createFileRoute("/_app/people/$handle")({
  validateSearch: Schema.toStandardSchemaV1(PeopleSearch),
  head: ({ params }) => ({ meta: [{ title: pageTitle(`@${params.handle}`) }] }),
  loader: ({ params }) => preload([personAtom(params.handle), accountsAtom]),
  component: PersonRoute
})

// The person's memory comes from the memory feature: the route composes it into the person's page.
function PersonRoute() {
  const search = Route.useSearch()
  const { handle } = Route.useParams()
  const detail = useAtomValue(personAtom(handle))
  const xUserId = AsyncResult.isSuccess(detail) ? detail.value.profile.id : null
  const memory = useMemo(
    () => xUserId === null ? undefined : <MemorySection scope="person" xUserId={xUserId} />,
    [xUserId]
  )
  return <PersonScreen search={search} handle={handle} memory={memory} />
}
