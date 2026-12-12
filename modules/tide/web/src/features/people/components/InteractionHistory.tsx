import type { Account } from "@envoyos/tide-domain/accounts/Account"

import type { Interaction, PersonDetail } from "@envoyos/tide-domain/people/Person"
import { Empty } from "@envoyos/tide-ui/empty"
import { Skeleton } from "@envoyos/tide-ui/skeleton"
import type { AccountRef } from "@envoyos/tide-ui/tide/account-avatar"
import { LoadProblem } from "@envoyos/tide-ui/tide/load-problem"
import { InteractionRow } from "@envoyos/tide-ui/tide/people/interaction-row"
import { MessageCircleIcon } from "lucide-react"

import { ListFooter } from "../../../components/ListFooter.tsx"
import { usePostLink } from "../../../components/RouteLinks.tsx"
import { useAccountRef } from "../../../hooks/useAccountRef.ts"
import { usePaged } from "../../../hooks/usePaged.ts"
import { historyPages } from "../atoms/people.ts"

const BUBBLE = <MessageCircleIcon />
const SAMPLE_ROW = (
  <div className="grid grid-cols-[32px_minmax(0,1fr)_auto] gap-3 py-3">
    <span className="size-8 rounded-[10px]" />
    <span className="flex flex-col gap-0.5">
      <span className="h-5 w-3/5">They replied to you</span>
      <span className="h-[18px] w-4/5">The words of the reply, or the post's opening</span>
    </span>
    <span className="h-5 w-12">1 Dec</span>
  </div>
)
const LOADING = (
  <Skeleton loading label="Loading what passed between you">
    <div className="rounded-[14px] px-4">
      {SAMPLE_ROW}
      {SAMPLE_ROW}
      {SAMPLE_ROW}
    </div>
  </Skeleton>
)
const MORE = <Skeleton loading label="Loading older exchanges">{SAMPLE_ROW}</Skeleton>

function Row({ interaction, account }: { readonly interaction: Interaction; readonly account: AccountRef }) {
  const link = usePostLink(interaction.post?.post.id)
  return <InteractionRow interaction={interaction} account={account} {...(link === undefined ? {} : { link })} />
}

function History({ handle, account }: { readonly handle: string; readonly account: Account }) {
  const ref = useAccountRef(account)
  const history = usePaged(historyPages.pages, historyPages.page, JSON.stringify({ handle, account: account.id }))
  if (history.failed) return <LoadProblem onRetry={history.retry}>Couldn't load what passed between you.</LoadProblem>
  if (history.items === undefined) return LOADING
  if (history.items.length === 0) {
    return <Empty icon={BUBBLE} title="Nothing between you yet" className="py-6" />
  }
  return (
    <div className="flex flex-col gap-3">
      <ul className="rounded-[14px] bg-bg px-4 shadow-card sm:px-5 dark:bg-bg-2 [&>li+li]:shadow-[inset_0_1px_0_var(--color-hairline)]">
        {history.items.map((interaction) => (
          <Row
            key={`${interaction.direction}-${interaction.kind}-${interaction.at.epochMilliseconds}`}
            interaction={interaction}
            account={ref}
          />
        ))}
      </ul>
      <ListFooter list={history} loading={MORE} problem="Couldn't load older exchanges." />
    </div>
  )
}

/** Everything that passed between a person and one of the user's accounts, both ways, newest first. */
export function InteractionHistory(
  { handle, account, detail }: { readonly handle: string; readonly account: Account; readonly detail: PersonDetail }
) {
  const stats = detail.stats.find((row) => row.accountId === account.id)
  return (
    <div className="grid min-w-0 gap-4">
      {stats && (
        <section className="grid gap-2 rounded-2xl border border-divider p-4">
          <h3 className="text-[13px] font-medium text-fg-muted">Last 30 days with @{account.handle}</h3>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {Object.entries({
              "Their replies": stats.theirReplies30d,
              "Your replies": stats.yourReplies30d,
              "Their mentions": stats.theirMentions30d,
              "Their likes": stats.theirLikes30d
            }).map(([label, value]) => (
              <div className="flex flex-col-reverse" key={label}>
                <dt className="text-[13px] text-fg-muted">{label}</dt>
                <dd className="text-xl font-bold tabular">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      <History handle={handle} account={account} />
    </div>
  )
}
