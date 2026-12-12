import * as DateTime from "effect/DateTime"
import { SunriseIcon } from "lucide-react"
import type { BriefFacts } from "../../domain/brief/Brief.ts"
import { AccountAvatar, type AccountRef } from "../account-avatar.tsx"

/** The first line of the newest finished cycle's summary, without a markdown heading's marks. */
const summaryLine = (facts: ReadonlyArray<BriefFacts>): string | null => {
  const cycles = facts.flatMap((fact) => fact.lastCycle === null ? [] : [fact.lastCycle])
  const newest = cycles.reduce<(typeof cycles)[number] | null>(
    (best, cycle) => best === null || DateTime.isGreaterThan(cycle.finishedAt, best.finishedAt) ? cycle : best,
    null
  )
  const line = newest?.summary.split("\n").map((part) => part.replace(/^#+\s*/, "").trim()).find((part) => part !== "")
  return line ?? null
}

/** The newest weekly review any account's facts carry, its summary without markdown headings' marks. */
const weeklyOf = (facts: ReadonlyArray<BriefFacts>): string | null => {
  const reviews = facts.flatMap((fact) => fact.weekly === null ? [] : [fact.weekly])
  const newest = reviews.reduce<(typeof reviews)[number] | null>(
    (best, review) => best === null || DateTime.isGreaterThan(review.finishedAt, best.finishedAt) ? review : best,
    null
  )
  return newest === null ? null : newest.summary.replace(/^#+\s*/gm, "").trim()
}

/**
 * The latest cycle and weekly review are shared across the account reports.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function BriefCard({ facts, accounts }: {
  readonly facts: ReadonlyArray<BriefFacts>
  readonly accounts: ReadonlyArray<AccountRef>
}) {
  const line = summaryLine(facts)
  const weekly = weeklyOf(facts)
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,360px),1fr))] items-start gap-x-8 gap-y-6 border-t border-divider pt-5 text-[15px] leading-[22px] text-fg [overflow-wrap:anywhere]">
      {line && (
        <div className="col-span-full flex items-start gap-3">
          <SunriseIcon aria-hidden="true" className="size-5 shrink-0 text-accent-700" />
          <p className="text-pretty">{line}</p>
        </div>
      )}
      {facts.map((fact) => {
        const account = accounts.find((candidate) => candidate.id === fact.accountId)
        const sections = fact.sections.filter((section) => section.kind !== "waiting")
        if (!account || (!fact.text && sections.length === 0)) return null
        return (
          <article key={fact.accountId} className="grid min-w-0 gap-5">
            <h2 className="flex min-w-0 items-center gap-2.5 font-semibold">
              <AccountAvatar account={account} size="md" />
              <span className="truncate">{account.name ?? `@${account.handle}`}</span>
              {account.name && <span className="max-w-1/2 truncate font-normal text-fg-muted">@{account.handle}</span>}
            </h2>
            {fact.text && <p className="whitespace-pre-line text-pretty">{fact.text}</p>}
            {sections.map((section) => (
              <section key={section.kind} className="grid gap-2 border-t border-divider pt-4">
                <h3 className="text-[16px] font-bold">{section.title}</h3>
                <ul className="grid gap-3">
                  {section.items.map((item, index) => (
                    // Items have no id and keep their order within the day.
                    // oxlint-disable-next-line react/no-array-index-key
                    <li key={index} className="text-pretty">
                      {item.postId ?
                        (
                          <a
                            href={`https://x.com/i/status/${item.postId}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="hover:text-accent-700 hover:underline underline-offset-2"
                          >
                            {item.text.replace(/https?:\/\/t\.co\/\w+/g, "").trim() || "View post on X"}
                          </a>
                        ) :
                        item.text}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </article>
        )
      })}
      {weekly && (
        <section className="col-span-full grid gap-2 border-t border-divider pt-5">
          <h2 className="font-semibold">This week's review</h2>
          <p className="whitespace-pre-line text-pretty">{weekly}</p>
        </section>
      )}
    </div>
  )
}
