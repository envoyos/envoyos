import { Empty } from "@envoyos/tide-ui/empty"
import { Skeleton, SkeletonProvider } from "@envoyos/tide-ui/skeleton"
import { LoadProblem } from "@envoyos/tide-ui/tide/load-problem"
import { PostCard } from "@envoyos/tide-ui/tide/post/post-card"
import { LibraryIcon } from "lucide-react"

import { Note, Preview, Section } from "../../docs/kit.tsx"
import { PERSONAL_REF, PRODUCT_REF } from "../../docs/samples/accounts.ts"
import {
  GIF_POST,
  LINK_POST,
  MISSING_PHOTO_POST,
  PHOTO_POSTS,
  QUOTE_POST,
  REPLY_POST,
  SENSITIVE_POST,
  STREAM_POST,
  TEXT_POST,
  UNKNOWN_AUTHOR_POST,
  VIDEO_POST
} from "../../docs/samples/x.ts"
import { DemoBar, retry, useDemoState } from "../../docs/states.tsx"
import type { PageMeta } from "../../registry.ts"

const ICON = <LibraryIcon />

export const meta: PageMeta = {
  title: "Post card",
  group: "Posts",
  order: 1,
  lead: "A post as X shows it, read from what the extension captured. Everything links out to X.",
  uses: ["skullet", "torph", "hls.js", "usehooks-ts", "date-fns"]
}

const SEEN_BY = [PERSONAL_REF, PRODUCT_REF]

function States() {
  const [state, control] = useDemoState()
  return (
    <div className="flex w-full max-w-[560px] flex-col gap-4">
      <DemoBar>{control}</DemoBar>
      {state === "error" ?
        <LoadProblem onRetry={retry}>Unable to load this post.</LoadProblem> :
        state === "empty" ?
        (
          <Empty
            icon={ICON}
            title="No posts yet"
            description="Posts appear here once the extension sees them on X."
          />
        ) :
        (
          <Skeleton data={state === "loading" ? null : TEXT_POST} sample={TEXT_POST} label="Loading post">
            {(card) => <PostCard card={card} seenBy={SEEN_BY} />}
          </Skeleton>
        )}
    </div>
  )
}

export default function PostCardPage() {
  return (
    <SkeletonProvider>
      <Section title="States" lead="Loading draws the card's own shape, so nothing moves when the post lands.">
        <Preview
          stage="beige"
          height="lg"
          code={`<Skeleton data={card} sample={sample}>\n  {(card) => <PostCard card={card} seenBy={accounts} />}\n</Skeleton>`}
        >
          <States />
        </Preview>
      </Section>

      <Section title="Replies, quotes and links" lead="Use the full card where the post is the subject.">
        <Preview stage="beige" height="xl">
          <div className="flex w-full max-w-[560px] flex-col gap-4">
            <DemoBar />
            <PostCard card={REPLY_POST} />
            <PostCard card={QUOTE_POST} seenBy={SEEN_BY} />
            <PostCard card={LINK_POST} />
            <PostCard card={UNKNOWN_AUTHOR_POST} />
          </div>
        </Preview>
      </Section>

      <Section
        title="Photos"
        lead="One to four, laid out as X lays them out. Each box is sized before the image loads."
      >
        <Preview stage="beige" height="xl">
          <div className="flex w-full max-w-[560px] flex-col gap-4">
            <DemoBar />
            {PHOTO_POSTS.map((card) => <PostCard key={card.post.id} card={card} />)}
            <PostCard card={MISSING_PHOTO_POST} />
            <PostCard card={SENSITIVE_POST} />
          </div>
        </Preview>
      </Section>

      <Section
        title="Video and GIFs"
        lead="Videos load nothing until played, then pick the MP4 that fits the screen, or stream with hls.js. GIFs loop only while on screen."
      >
        <Preview stage="beige" height="xl">
          <div className="flex w-full max-w-[560px] flex-col gap-4">
            <DemoBar />
            <PostCard card={VIDEO_POST} />
            <PostCard card={STREAM_POST} />
            <PostCard card={GIF_POST} />
          </div>
        </Preview>
        <Note>
          Keys while the player has focus: Space or K plays and pauses, the arrows skip 5 seconds, M mutes, F goes full
          screen.
        </Note>
      </Section>

      <Section title="Compact" lead="Use it in lists beside other content: the Today page, a suggestion's target.">
        <Preview stage="beige" height="lg">
          <div className="flex w-full max-w-[420px] flex-col gap-3">
            <DemoBar />
            <PostCard card={TEXT_POST} variant="compact" seenBy={SEEN_BY} />
            <PostCard card={PHOTO_POSTS[3]} variant="compact" />
            <PostCard card={QUOTE_POST} variant="compact" />
          </div>
        </Preview>
      </Section>
    </SkeletonProvider>
  )
}
