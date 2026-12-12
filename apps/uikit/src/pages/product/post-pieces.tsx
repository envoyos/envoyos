import { useCallback, useState } from "react"

import { Button } from "@envoyos/ui/button"
import { NewItemsPill, type PillFace } from "../../examples/tide/new-items-pill.tsx"
import { PostBody } from "../../examples/tide/post/post-body.tsx"
import { PostByline } from "../../examples/tide/post/post-byline.tsx"
import { PostMetrics } from "../../examples/tide/post/post-metrics.tsx"
import { ProfileHoverCard, ProfilePreview } from "../../examples/tide/post/profile-hover-card.tsx"

import { Note, Preview, Section } from "../../docs/kit.tsx"
import {
  ARTICLE_POST,
  CITY_HALL,
  COUNTED_POLL_POST,
  FINAL_POLL_POST,
  LARGE_LINK_POST,
  LONG_POST,
  NOOR,
  OPEN_POLL_POST,
  QUOTE_ONE_PHOTO,
  QUOTE_THREE_PHOTOS,
  QUOTE_VIDEO,
  QUOTE_WITH_PHOTO,
  SMALL_LINK_POST
} from "../../docs/samples/x-rich.ts"
import { KAITO, LENA, MIRA, NOW, TEXT_POST } from "../../docs/samples/x.ts"
import { DemoBar } from "../../docs/states.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Post body",
  group: "Posts",
  order: 2,
  lead: "The pieces inside a post: checks and badges, the profile card, quotes, polls, articles, links and counts.",
  uses: ["@ui-sdk/react", "motion"]
}

const SHOWN_AT = new Date(NOW)

const BYLINE_PEOPLE = [MIRA, KAITO, CITY_HALL, NOOR] as const

const QUOTES = [QUOTE_ONE_PHOTO, QUOTE_THREE_PHOTOS, QUOTE_VIDEO, QUOTE_WITH_PHOTO]
const EMBEDS = [ARTICLE_POST, COUNTED_POLL_POST, FINAL_POLL_POST, OPEN_POLL_POST, LARGE_LINK_POST, SMALL_LINK_POST]

const FRAME = "w-full max-w-[560px]"
const PILL_FACES: Array<PillFace> = [
  { id: "mira", name: MIRA.name, avatarUrl: MIRA.avatarUrl, colour: null },
  { id: "lena", name: LENA.name, avatarUrl: LENA.avatarUrl, colour: null },
  { id: "kaito", name: KAITO.name, avatarUrl: KAITO.avatarUrl, colour: null }
]

function Pill() {
  const [count, setCount] = useState(3)
  const add = useCallback(() => setCount((value) => value + 1), [])
  const reset = useCallback(() => setCount(0), [])
  return (
    <div className="flex w-full max-w-[560px] flex-col gap-4">
      <DemoBar>
        <Button variant="outline" size="sm" onClick={add}>Add a new item</Button>
      </DemoBar>
      <div className="relative h-40 overflow-hidden rounded-2xl shadow-hairline">
        <NewItemsPill
          count={count}
          faces={PILL_FACES}
          label={count === 1 ? "1 new suggestion" : `${count} new suggestions`}
          onReveal={reset}
          className="absolute inset-x-0 top-3"
        />
      </div>
    </div>
  )
}

export default function PostPiecesPage() {
  return (
    <>
      <Section
        title="Bylines and checks"
        lead="The check keeps X's colours: blue for Premium, gold for businesses, grey for governments. An organisation's badge follows it. Hover a name for the profile card."
      >
        <Preview stage="beige" height="md">
          <div className={`${FRAME} flex flex-col gap-4`}>
            <DemoBar />
            {BYLINE_PEOPLE.map((person) => (
              <PostByline
                key={person.id}
                post={TEXT_POST.post}
                author={person}
                now={SHOWN_AT}
              />
            ))}
          </div>
        </Preview>
      </Section>

      <Section
        title="Profile card"
        lead="What the hover card shows: banner, avatar, name with its check and badge, bio and counts."
      >
        <Preview stage="beige" height="lg">
          <div className="flex w-full flex-col items-center gap-4">
            <DemoBar />
            <div className="w-[300px] overflow-hidden rounded-2xl bg-popover shadow-hairline">
              <ProfilePreview user={NOOR} />
            </div>
            <p className="text-[15px] leading-5 text-fg">
              Hover or focus{" "}
              <ProfileHoverCard user={CITY_HALL} className="font-bold hover:underline">
                {CITY_HALL.name}
              </ProfileHoverCard>{" "}
              to open the same card.
            </p>
          </div>
        </Preview>
      </Section>

      <Section
        title="Quotes"
        lead="One photo or video runs to the edges, several scroll sideways. When the post above has its own media, the quote's media shrinks to a square beside its text."
      >
        <Preview stage="beige" height="xl">
          <div className={`${FRAME} flex flex-col gap-6`}>
            <DemoBar />
            {QUOTES.map((card) => <PostBody key={card.post.id} card={card} now={SHOWN_AT} />)}
          </div>
        </Preview>
      </Section>

      <Section
        title="Articles, polls and links"
        lead="Votes show as bars once X reported them; until then, the choices are outlined. A link card shows only when nothing else takes its place."
      >
        <Preview stage="beige" height="xl">
          <div className={`${FRAME} flex flex-col gap-6`}>
            <DemoBar />
            {EMBEDS.map((card) => <PostBody key={card.post.id} card={card} now={SHOWN_AT} />)}
          </div>
        </Preview>
      </Section>

      <Section title="Long posts" lead="A long post opens cut at eight lines, with X's Show more under it.">
        <Preview stage="beige" height="lg">
          <div className={`${FRAME} flex flex-col gap-4`}>
            <DemoBar />
            <PostBody card={LONG_POST} now={SHOWN_AT} />
          </div>
        </Preview>
      </Section>

      <Section
        title="Counts"
        lead="The row layout spreads replies, reposts, likes and views, then bookmarks and a link to the post on X."
      >
        <Preview stage="beige" height="sm">
          <div className={`${FRAME} flex flex-col gap-4`}>
            <DemoBar />
            <PostMetrics counts={TEXT_POST.post.counts} layout="row" href="https://x.com/mira_builds" />
          </div>
        </Preview>
      </Section>

      <Section
        title="New items pill"
        lead="Floats under the top bar while new items wait, and goes once they are shown."
      >
        <Preview stage="beige" height="md">
          <Pill />
        </Preview>
        <Note>
          In the app the pill is fixed to the window. Here it sits inside a frame, with a class that overrides its
          position.
        </Note>
      </Section>
    </>
  )
}
