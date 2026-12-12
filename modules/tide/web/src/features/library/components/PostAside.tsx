import type { AccountId } from "@envoyos/tide-domain/Ids"
import type { PostDetail } from "@envoyos/tide-domain/library/PostCard"
import { AccountAvatar, type AccountRef } from "@envoyos/tide-ui/tide/account-avatar"
import { PostSightings } from "@envoyos/tide-ui/tide/post/post-sightings"
import { BookmarkIcon, HeartIcon, Repeat2Icon } from "lucide-react"
import { type ReactNode, useId, useMemo } from "react"

const SMALL = new Intl.NumberFormat("en", { maximumFractionDigits: 1 })
const LARGE = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 })
// A rate as people read it: "9.5", "245", "1.2K".
const rate = (value: number) => value < 10 ? SMALL.format(value) : LARGE.format(Math.round(value))

/** A titled card of the post's side panel. */
export function AsideCard({ title, children }: { readonly title: string; readonly children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2 rounded-[14px] bg-bg p-4 shadow-card dark:bg-bg-2">
      <h2 id={id} className="text-[15px] leading-5 font-semibold text-fg">{title}</h2>
      {children}
    </section>
  )
}

function State({ icon, label }: { readonly icon: ReactNode; readonly label: string }) {
  return (
    <li className="inline-flex h-6 items-center gap-1 rounded-full bg-accent-100 px-2 text-[12px] font-medium text-accent-700 dark:text-accent [&_svg]:size-3.5">
      {icon}
      {label}
    </li>
  )
}

const HEART = <HeartIcon aria-hidden="true" />
const MARK = <BookmarkIcon aria-hidden="true" />
const REPOST = <Repeat2Icon aria-hidden="true" />

/**
 * The post page's side: how fast it is growing, where each account saw it, and what each account did to it.
 */
export function PostAside({
  detail,
  refs
}: {
  readonly detail: PostDetail
  readonly refs: ReadonlyMap<string, AccountRef>
}) {
  const sightings = useMemo(
    () => detail.sightings.toSorted((a, b) => b.at.epochMilliseconds - a.at.epochMilliseconds),
    [detail.sightings]
  )
  const states = detail.states.flatMap((state) => {
    const account = refs.get(state.accountId as AccountId)
    return account === undefined ? [] : [{ ...state, account }]
  })

  return (
    <>
      {detail.growth === null ? null : (
        <AsideCard title="Growing">
          <p className="text-[14px] leading-5 text-fg-muted">
            <b className="text-[22px] leading-7 font-semibold tracking-[-0.02em] text-fg tabular">
              {rate(detail.growth.engagementsPerHour)}
            </b>{" "}
            engagements an hour
            {detail.growth.viewsPerHour === null ?
              "" :
              `, ${rate(detail.growth.viewsPerHour)} views an hour`}
            {`, over ${Math.max(1, Math.round(detail.growth.hours))} h`}
          </p>
        </AsideCard>
      )}
      {sightings.length === 0 ? null : (
        <AsideCard title="Seen by your accounts">
          <PostSightings sightings={sightings} accounts={refs} />
        </AsideCard>
      )}
      {states.length === 0 ? null : (
        <AsideCard title="What you did">
          <ul className="flex flex-col">
            {states.map((state) => (
              <li
                key={state.accountId}
                className="flex items-center gap-2.5 py-2 [&+li]:shadow-[inset_0_1px_0_var(--color-hairline)]"
              >
                <AccountAvatar account={state.account} size="sm" />
                <span className="min-w-0 flex-1 truncate text-[14px] font-medium text-fg">@{state.account.handle}</span>
                {state.liked || state.reposted || state.bookmarked ?
                  (
                    <ul className="flex gap-1">
                      {state.liked ? <State icon={HEART} label="Liked" /> : null}
                      {state.reposted ? <State icon={REPOST} label="Reposted" /> : null}
                      {state.bookmarked ? <State icon={MARK} label="Saved" /> : null}
                    </ul>
                  ) :
                  <span className="text-[13px] text-fg-muted">Only read</span>}
              </li>
            ))}
          </ul>
        </AsideCard>
      )}
    </>
  )
}
