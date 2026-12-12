/**
 * Example people and posts for the post pieces page: checks and badges, polls, articles, long posts, quotes with each
 * media layout and link cards. Every name, handle and number is invented; pictures come from picsum.photos.
 */
import type { XCard } from "../../examples/domain/x/XPost.ts"

import { ago, card, hours, KAITO, LENA, MIRA, person, photo, post, textOf, VIDEO } from "./x.ts"

/**
 * A person with the organisation's badge X shows after the name.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const NOOR = person({
  handle: "noor_at_loom",
  name: "Noor Haddad",
  bio: "Design engineer at Loom & Lathe. Building calm tools.",
  avatarUrl: "https://picsum.photos/id/177/200/200",
  bannerUrl: "https://picsum.photos/id/1043/1500/500",
  verified: true,
  affiliate: {
    label: "Loom & Lathe",
    imageUrl: "https://picsum.photos/id/119/64/64",
    url: "https://x.com/loomandlathe"
  },
  followers: 7_850,
  following: 345
})

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const CITY_HALL = person({
  handle: "harbortown_gov",
  name: "Harbortown City",
  bio: "The official account of the city of Harbortown. Service alerts and public notices.",
  avatarUrl: "https://picsum.photos/id/1067/200/200",
  bannerUrl: "https://picsum.photos/id/1016/1500/500",
  verified: true,
  verifiedType: "Government",
  followers: 214_000,
  following: 120
})

const POLL_ENDS = ago(-hours(20))

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const COUNTED_POLL_POST = card(
  MIRA,
  post(MIRA, textOf("Which would you reach for first in a new service?"), {
    poll: {
      choices: [
        { label: "Layers", votes: 3_420 },
        { label: "Plain functions", votes: 1_980 },
        { label: "A DI container", votes: 640 }
      ],
      endsAt: POLL_ENDS,
      final: false
    }
  })
)

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const FINAL_POLL_POST = card(
  LENA,
  post(LENA, textOf("Tabs or spaces, final answer."), {
    createdAt: ago(hours(80)),
    poll: {
      choices: [{ label: "Tabs", votes: 212 }, { label: "Spaces", votes: 388 }],
      endsAt: ago(hours(8)),
      final: true
    }
  })
)

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const OPEN_POLL_POST = card(
  KAITO,
  post(KAITO, textOf("Would you run an agent that renews your names for you?"), {
    poll: {
      choices: [
        { label: "Yes, with a cap", votes: null },
        { label: "Only with approval", votes: null },
        { label: "No", votes: null }
      ],
      endsAt: POLL_ENDS,
      final: false
    }
  })
)

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const ARTICLE_POST = card(
  NOOR,
  post(NOOR, textOf("I wrote down how we rebuilt our design tokens."), {
    article: {
      id: "1870000000000000001",
      title: "Seven lessons from rebuilding a token system",
      previewText: "We deleted four hundred colours and the product got calmer. Here is what we kept, and why.",
      coverUrl: "https://picsum.photos/id/1039/1200/628",
      publishedAt: null,
      text: null
    }
  })
)

const LONG_LINES = [
  "Notes from a year of running a tiny devtools company.",
  "",
  "1. Write the changelog before the feature. It tells you whether anyone will care.",
  "2. Answer support in public. The second person to ask is already reading the first answer.",
  "3. Price on the day you launch, not the day it feels ready.",
  "4. Keep a list of what you said no to, and read it when you are tempted.",
  "5. Talk to one customer a week. Not a survey, a call.",
  "6. Ship small on Tuesdays. Nobody reads Friday launches.",
  "7. Hire slowly, but write the job post early. It sharpens what you need.",
  "8. Tell people what broke. They remember honesty longer than uptime.",
  "9. Rest. The roadmap will still be there."
]

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const LONG_POST = card(
  MIRA,
  post(MIRA, textOf(LONG_LINES.join("\n")), { isLong: true })
)

const QUOTED_TEXT = textOf("We just crossed ten thousand people on the waitlist. Thank you all.")

type Media = ReadonlyArray<ReturnType<typeof photo> | typeof VIDEO>

/** A post quoting one of Lena's; `own` is the quoting post's media, which makes the quote's media a small square. */
const quotedBy = (quoter: typeof KAITO, saying: string, quotedMedia: Media, own: Media = []) => {
  const original = post(LENA, QUOTED_TEXT, { media: quotedMedia, createdAt: ago(hours(9)) })
  return card(
    quoter,
    post(quoter, textOf(saying), { quoteOf: original.id, media: own, createdAt: ago(hours(2)) }),
    { post: original, author: LENA }
  )
}

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const QUOTE_ONE_PHOTO = quotedBy(KAITO, "Well earned.", [photo(1011, 1600, 1067)])

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const QUOTE_THREE_PHOTOS = quotedBy(MIRA, "The launch week, in pictures.", [
  photo(1035, 1200, 1600),
  photo(1039, 1600, 1067),
  photo(1043, 1600, 1067)
])

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const QUOTE_VIDEO = quotedBy(NOOR, "Watch to the end.", [VIDEO])

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const QUOTE_WITH_PHOTO = quotedBy(MIRA, "Our desk, now.", [photo(1050, 1600, 1067)], [photo(1062, 1600, 1067)])

const LARGE_CARD: XCard = {
  kind: "summary_large_image",
  url: "https://effect.website",
  title: "Effect: the missing standard library for TypeScript",
  description: "Build robust apps with typed errors, resources and concurrency.",
  domain: "effect.website",
  image: { url: "https://picsum.photos/id/180/1200/628", width: 1200, height: 628, altText: null }
}

const SMALL_CARD: XCard = {
  kind: "summary",
  url: "https://notes.example.com/calm-tools",
  title: "Calm tools are quiet by design",
  description: "Why the best interface is often the one that says the least.",
  domain: "notes.example.com",
  image: { url: "https://picsum.photos/id/1025/400/400", width: 400, height: 400, altText: null }
}

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const LARGE_LINK_POST = card(
  KAITO,
  post(KAITO, textOf("If you build agents in TypeScript, read this twice."), { card: LARGE_CARD })
)

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const SMALL_LINK_POST = card(
  NOOR,
  post(NOOR, textOf("A short essay I keep sending to people."), { card: SMALL_CARD })
)
