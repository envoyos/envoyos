import { BookmarkIcon } from "lucide-react"
import { Sighting } from "../../examples/domain/library/PostCard.ts"
import { PostCard } from "../../examples/tide/post/post-card.tsx"
import { PostSightings } from "../../examples/tide/post/post-sightings.tsx"
import { PostThread } from "../../examples/tide/post/post-thread.tsx"

import { Preview, Section } from "../../docs/kit.tsx"
import { PERSONAL_REF, PRODUCT_REF } from "../../docs/samples/accounts.ts"
import { ago, hours, minutes, REPLY_POST, TEXT_POST } from "../../docs/samples/x.ts"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Post page",
  group: "Posts",
  order: 3,
  lead:
    "A post in the library: a card that opens it, the conversation with your accounts marked, and where each account saw it.",
  uses: ["date-fns"]
}

const REFS = new Map([[PERSONAL_REF.id as string, PERSONAL_REF], [PRODUCT_REF.id as string, PRODUCT_REF]])
// Lena's reply stands in for one of the user's accounts, so the thread shows how theirs are marked.
const BY_X = new Map([[REPLY_POST.post.authorId as string, PERSONAL_REF]])
const THREAD = [TEXT_POST, REPLY_POST]
const SIGHTINGS = [
  new Sighting({
    accountId: PERSONAL_REF.id,
    surface: "forYou",
    position: 3,
    promoted: false,
    socialContext: "Kaito Sato liked",
    at: ago(minutes(30))
  }),
  new Sighting({
    accountId: PRODUCT_REF.id,
    surface: "search",
    position: 0,
    promoted: true,
    socialContext: null,
    at: ago(hours(5))
  })
]
const OPENS = <a href="#post-page" aria-label="Open" />
const CONTEXT = (
  <>
    <BookmarkIcon aria-hidden="true" />
    pricing, swipe file
  </>
)

export default function PostPagePage() {
  return (
    <>
      <Section
        title="Card that opens"
        lead="With a link the whole card opens the post in tide; its own links, media and buttons still work. The line above says why it is in a list."
      >
        <Preview stage="beige">
          <div className="w-full max-w-[560px]">
            <PostCard card={TEXT_POST} link={OPENS} context={CONTEXT} />
          </div>
        </Preview>
      </Section>

      <Section title="Conversation" lead="Oldest first on X's rail; posts by your accounts are tinted and named.">
        <Preview stage="beige">
          <div className="w-full max-w-[560px] rounded-[14px] bg-bg p-1.5 shadow-card dark:bg-bg-2">
            <PostThread posts={THREAD} accounts={BY_X} currentId={TEXT_POST.post.id} />
          </div>
        </Preview>
      </Section>

      <Section
        title="Sightings"
        lead="Each time an account was shown the post: where, how far down, X's reason, and paid placement."
      >
        <Preview stage="beige">
          <div className="w-full max-w-[360px] rounded-[14px] bg-bg p-4 shadow-card dark:bg-bg-2">
            <PostSightings sightings={SIGHTINGS} accounts={REFS} />
          </div>
        </Preview>
      </Section>
    </>
  )
}
