import { Badge } from "@envoyos/ui/badge"
import { Interaction } from "../../examples/domain/people/Person.ts"
import { AccountRelation } from "../../examples/tide/people/account-relation.tsx"
import { InteractionRow } from "../../examples/tide/people/interaction-row.tsx"
import { PersonCard } from "../../examples/tide/people/person-card.tsx"

import { Preview, Section } from "../../docs/kit.tsx"
import { PERSONAL_REF, PRODUCT_REF } from "../../docs/samples/accounts.ts"
import { ago, hours, KAITO, NOW, REPLY_POST, TEXT_POST } from "../../docs/samples/x.ts"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Person page",
  group: "People",
  order: 2,
  lead:
    "A person on a list with what passed between you, the exchanges both ways, and how they stand with each account.",
  uses: ["date-fns"]
}

const NOW_DATE = new Date(NOW)
const STANDING = [{ account: PERSONAL_REF, follows: true, followedBy: true }]
const OPENS = <a href="#person-page" aria-label="Open" />
const INTERACTIONS = [
  new Interaction({ direction: "fromThem", kind: "reply", at: ago(hours(3)), post: REPLY_POST, text: null }),
  new Interaction({
    direction: "fromAccount",
    kind: "reply",
    at: ago(hours(20)),
    post: TEXT_POST,
    text: "The error channel is the docs."
  }),
  new Interaction({ direction: "fromThem", kind: "follow", at: ago(hours(70)), post: null, text: null })
]
const MUTUAL = { follows: true, followedBy: true } as const
const FOLLOWS_YOU = { follows: false, followedBy: true } as const
const CHANGE = { change: "followedBy", at: new Date(NOW - 2 * 86_400_000) } as const
const LISTS = (
  <ul className="flex gap-1.5">
    <li>
      <Badge size="sm" tone="accent">Inner circle</Badge>
    </li>
  </ul>
)

export default function PersonPagePage() {
  return (
    <>
      <Section title="On a list" lead="A card that opens the person, with what the list knows of them under it.">
        <Preview stage="beige">
          <div className="w-full max-w-[560px]">
            <PersonCard person={KAITO} standings={STANDING} link={OPENS}>
              <p className="text-[13px] leading-[18px] text-fg-muted">
                Engaged with you 6 times, you twice, last 3 hours ago
              </p>
            </PersonCard>
          </div>
        </Preview>
      </Section>

      <Section title="Between you" lead="Each exchange both ways: an arrow in from them, out from your account.">
        <Preview stage="beige">
          <ul className="w-full max-w-[560px] rounded-[14px] bg-bg px-5 shadow-card dark:bg-bg-2 [&>li+li]:shadow-[inset_0_1px_0_var(--color-hairline)]">
            {INTERACTIONS.map((interaction) => (
              <InteractionRow key={interaction.at.epochMilliseconds} interaction={interaction} account={PERSONAL_REF} />
            ))}
          </ul>
        </Preview>
      </Section>

      <Section
        title="With your accounts"
        lead="The tie both ways per account, its latest change, and the lists they are on."
      >
        <Preview stage="beige">
          <div className="w-full max-w-[340px] rounded-[14px] bg-bg px-4 shadow-card dark:bg-bg-2 [&>*+*]:shadow-[inset_0_1px_0_var(--color-hairline)]">
            <AccountRelation relation={MUTUAL} account={PERSONAL_REF} now={NOW_DATE} lists={LISTS} />
            <AccountRelation relation={FOLLOWS_YOU} account={PRODUCT_REF} now={NOW_DATE} change={CHANGE} />
          </div>
        </Preview>
      </Section>
    </>
  )
}
