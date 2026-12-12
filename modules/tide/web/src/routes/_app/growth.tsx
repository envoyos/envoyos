import { createFileRoute, Outlet } from "@tanstack/react-router"
import * as Option from "effect/Option"
import * as Schema from "effect/Schema"

import { GrowthTabs } from "../../features/growth/components/GrowthTabs.tsx"
import { PostsSearch } from "../../features/growth/model/search.ts"

export const Route = createFileRoute("/_app/growth")({
  // Only the account is read here, to keep it across tabs; each tab decodes its own params.
  validateSearch: (search: Record<string, unknown>): PostsSearch =>
    Option.getOrElse(Schema.decodeUnknownOption(PostsSearch)({ account: search["account"] }), () => ({})),
  component: GrowthLayout
})

function GrowthLayout() {
  const { account } = Route.useSearch()
  return (
    <div className="mx-auto grid w-full max-w-[1200px] flex-1 grid-cols-[minmax(0,1fr)] content-start gap-4 border-divider px-4 pb-24 md:border-x md:px-5 md:pb-10">
      <h1 className="pt-4 text-center text-xl font-bold">Growth</h1>
      <GrowthTabs account={account} />
      <Outlet />
    </div>
  )
}
