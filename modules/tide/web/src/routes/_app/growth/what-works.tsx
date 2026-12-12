import { createFileRoute } from "@tanstack/react-router"
import * as Option from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Schema from "effect/Schema"
import { useCallback } from "react"
import { scopedAccountsAtom } from "../../../atoms/accounts.ts"
import { bestTimesAtom } from "../../../atoms/bestTimes.ts"
import { settingsAtom } from "../../../atoms/settings.ts"
import { byTagAtom, sourcesAtom } from "../../../features/growth/atoms/whatWorks.ts"
import { WhatWorksSearch } from "../../../features/growth/model/search.ts"
import { WhatWorksScreen } from "../../../features/growth/screens/WhatWorksScreen.tsx"
import { browserRegistry, preload } from "../../../lib/atomRegistry.ts"
import { pageTitle } from "../../../lib/documentHead.ts"

export const Route = createFileRoute("/_app/growth/what-works")({
  // Each param is read on its own: one that no longer reads (an old link) is dropped, never an error page.
  validateSearch: (search: Record<string, unknown>): WhatWorksSearch => ({
    ...Option.getOrElse(Schema.decodeUnknownOption(WhatWorksSearch)({ account: search["account"] }), () => ({})),
    ...Option.getOrElse(Schema.decodeUnknownOption(WhatWorksSearch)({ days: search["days"] }), () => ({}))
  }),
  head: () => ({ meta: [{ title: pageTitle("What works") }] }),
  loaderDeps: ({ search }) => ({ account: search.account, days: search.days }),
  loader: async ({ deps }) => {
    await preload([scopedAccountsAtom, settingsAtom])
    const accounts = browserRegistry.get(scopedAccountsAtom)
    if (!AsyncResult.isSuccess(accounts)) return
    const account = accounts.value.find((entry) => entry.id === deps.account) ?? accounts.value[0]
    if (account === undefined || account.verifiedAt === null) return
    const days = deps.days === 90 ? "90" : "28"
    await preload([byTagAtom(account.id)(days), sourcesAtom(account.id)(days), bestTimesAtom(account.id)])
  },
  component: WhatWorksRoute
})

function WhatWorksRoute() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const onSearch = useCallback((next: WhatWorksSearch) => void navigate({ search: next, replace: true }), [navigate])
  return <WhatWorksScreen search={search} onSearch={onSearch} />
}
