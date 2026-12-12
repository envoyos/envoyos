import type { PersonDetail } from "@envoyos/tide-domain/people/Person"
import { Badge } from "@envoyos/tide-ui/badge"
import type { AccountRef } from "@envoyos/tide-ui/tide/account-avatar"
import { AccountRelation, relationChangeOf } from "@envoyos/tide-ui/tide/people/account-relation"
import { format } from "date-fns"
import * as DateTime from "effect/DateTime"
import { type ReactNode, useId, useMemo } from "react"
import { useNow } from "../../../hooks/useNow.ts"
import { LISTS } from "../model/lists.ts"
import { Reciprocity } from "./Reciprocity.tsx"

const LIST_LABELS = new Map(LISTS.map(([list, label]) => [list as string, label]))

function AsideCard({ title, children }: { readonly title: string; readonly children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="flex flex-col gap-1 rounded-[14px] bg-bg p-4 shadow-card dark:bg-bg-2">
      <h2 id={id} className="text-[15px] leading-5 font-semibold text-fg">{title}</h2>
      {children}
    </section>
  )
}

function Fact({ label, children }: { readonly label: string; readonly children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-2 [&+div]:shadow-[inset_0_1px_0_var(--color-hairline)]">
      <dt className="text-[14px] text-fg-muted">{label}</dt>
      <dd className="text-end text-[14px] font-medium text-fg">{children}</dd>
    </div>
  )
}

function Relation({
  relation,
  account,
  detail,
  now
}: {
  readonly relation: PersonDetail["relations"][number]
  readonly account: AccountRef
  readonly detail: PersonDetail
  readonly now: Date
}) {
  const change = useMemo(() => {
    const latest = detail.changes
      .filter((each) => each.accountId === relation.accountId)
      .toSorted((a, b) => b.at.epochMilliseconds - a.at.epochMilliseconds)[0]
    return latest === undefined ? undefined : relationChangeOf(latest)
  }, [detail.changes, relation.accountId])
  const stats = detail.stats.find((each) => each.accountId === relation.accountId)
  const lists = useMemo(
    () =>
      relation.lists.length === 0 && stats === undefined ? undefined : (
        <>
          {relation.lists.length === 0 ? null : (
            <ul className="flex flex-wrap gap-1.5" aria-label="On your lists">
              {relation.lists.map((list) => (
                <li key={list}>
                  <Badge size="sm" tone="accent">{LIST_LABELS.get(list) ?? list}</Badge>
                </li>
              ))}
            </ul>
          )}
          {stats === undefined ? null : <Reciprocity stats={stats} />}
        </>
      ),
    [relation.lists, stats]
  )
  return (
    <AccountRelation
      relation={relation}
      account={account}
      now={now}
      {...(change === undefined ? {} : { change })}
      {...(lists === undefined ? {} : { lists })}
    />
  )
}

/**
 * A person page's side: how they stand with each account and how they answer each other, their memory, and what X
 * says about the account.
 */
export function PersonAside({
  detail,
  refs
}: {
  readonly detail: PersonDetail
  readonly refs: ReadonlyMap<string, AccountRef>
}) {
  const now = new Date(useNow(60_000))
  const about = detail.about

  return (
    <>
      {detail.relations.length === 0 ? null : (
        <AsideCard title="With your accounts">
          <div className="flex flex-col [&>*+*]:shadow-[inset_0_1px_0_var(--color-hairline)]">
            {detail.relations.map((relation) => {
              const account = refs.get(relation.accountId)
              return account === undefined ?
                null :
                <Relation key={relation.accountId} relation={relation} account={account} detail={detail} now={now} />
            })}
          </div>
        </AsideCard>
      )}
      {about === null || (about.basedIn === null && about.handleChanges === null && about.verifiedSince === null) ?
        null :
        (
          <AsideCard title="About this account">
            <dl>
              {about.basedIn === null ? null : <Fact label="Based in">{about.basedIn}</Fact>}
              {about.handleChanges === null ? null : (
                <Fact label="Handle changes">
                  {about.handleChanges === 0 ? "None" : about.handleChanges}
                  {about.lastHandleChange === null ?
                    "" :
                    `, last ${format(DateTime.toDate(about.lastHandleChange), "MMM yyyy")}`}
                </Fact>
              )}
              {about.verifiedSince === null ?
                null :
                <Fact label="Verified since">{format(DateTime.toDate(about.verifiedSince), "MMMM yyyy")}</Fact>}
            </dl>
          </AsideCard>
        )}
    </>
  )
}
