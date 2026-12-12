import { Tabs, TabsList, TabsTab } from "@envoyos/tide-ui/tabs"
import { Link, useRouterState } from "@tanstack/react-router"
import { useMemo } from "react"
import { GROWTH_TABS, type GrowthTab, tabOf } from "../model/tabs.ts"

function GrowthTabLink(
  { to, label, account }: { readonly to: GrowthTab; readonly label: string; readonly account: string | undefined }
) {
  const search = useMemo(() => account === undefined ? {} : { account }, [account])
  const link = useMemo(() => <Link to={to} search={search} />, [search, to])
  return <TabsTab className="flex-1" value={to} render={link}>{label}</TabsTab>
}

/**
 * Growth's tabs, each a link so it has its own URL. The row scrolls sideways inside itself on a phone; `account` rides
 * along so the account picked stays picked.
 */
export function GrowthTabs({ account }: { readonly account: string | undefined }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  return (
    <Tabs className="sticky top-0 z-20 bg-bg" value={tabOf(pathname) ?? null}>
      <TabsList
        aria-label="Growth"
        className="-mx-4 w-[calc(100%+2rem)] max-w-none px-2 shadow-[inset_0_-1px_0_var(--color-divider)] md:-mx-5 md:w-[calc(100%+2.5rem)] md:px-0"
      >
        {GROWTH_TABS.map(({ to, label }) => <GrowthTabLink key={to} to={to} label={label} account={account} />)}
      </TabsList>
    </Tabs>
  )
}
