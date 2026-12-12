/** Example suggestions, activity, briefs and cycles for the product pages. Every one is invented. */
import { type ActivityItem, BrowsingSession } from "../../examples/domain/activity/Activity.ts"
import { BriefFacts } from "../../examples/domain/brief/Brief.ts"
import { Cycle } from "../../examples/domain/cycles/Cycle.ts"
import { CycleId, SuggestionId } from "../../examples/domain/Ids.ts"
import { Suggestion } from "../../examples/domain/suggestions/Suggestion.ts"

import { ACCOUNTS } from "./accounts.ts"
import { ago, hours, LINK_POST, minutes, REPLY_POST, TEXT_POST } from "./x.ts"

const [PERSONAL, PRODUCT] = ACCOUNTS

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const suggestion = (id: string, fields: Partial<ConstructorParameters<typeof Suggestion>[0]>) =>
  new Suggestion({
    id: SuggestionId.make(`suggestion_01jf8zq3m27ab8c4d5e6f7g8h${id}`),
    accountId: PERSONAL.id,
    kind: "post",
    status: "proposed",
    draft: { kind: "post", text: "" },
    yourDraft: null,
    why: null,
    priority: "today",
    targetPostId: null,
    targetAuthorId: null,
    suggestedAt: null,
    scheduledAt: null,
    expiresAt: ago(-hours(7 * 24)),
    postedPostId: null,
    postedAt: null,
    match: null,
    outcome: null,
    origin: { kind: "model", job: "cycle", model: "example" },
    lastNote: null,
    createdAt: ago(hours(2)),
    updatedAt: ago(hours(2)),
    ...fields
  })

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const REPLY = suggestion("1", {
  kind: "reply",
  draft: {
    kind: "reply",
    angle:
      "Share the moment it clicked for you: the first refactor where the error type told you something the tests didn't."
  },
  why: "Mira's post is getting replies fast, and your last two posts on typed errors did well.",
  targetPostId: TEXT_POST.post.id,
  expiresAt: ago(-minutes(48))
})

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const REPLY_LATER = suggestion("2", {
  kind: "reply",
  draft: { kind: "reply", angle: "Ask which part of the migration took longest; you hit the same wall last month." },
  targetPostId: REPLY_POST.post.id,
  expiresAt: ago(-hours(30))
})

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const POST = suggestion("3", {
  kind: "post",
  draft: {
    kind: "post",
    text:
      "Typed errors aren't about catching more bugs. They're about reading a function and knowing what can go wrong before you call it."
  },
  why: "Your audience engages most with short opinions on Effect in the evening.",
  suggestedAt: ago(-hours(5))
})

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const THREAD = suggestion("4", {
  kind: "thread",
  status: "kept",
  accountId: PRODUCT.id,
  draft: {
    kind: "thread",
    parts: [
      { text: "We rebuilt onboarding in a week. Here's what we cut, and why signups went up." },
      { text: "1. We removed the workspace step. Nobody knew what to put there." },
      { text: "2. The first screen now shows a real result in 20 seconds." }
    ]
  },
  suggestedAt: ago(-hours(26))
})

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const QUOTE = suggestion("5", {
  kind: "quote",
  status: "scheduled",
  draft: { kind: "quote", text: "If you're building agents in TypeScript, this is the reading list." },
  targetPostId: LINK_POST.post.id,
  scheduledAt: ago(-hours(3))
})

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const THREAD_LONG = suggestion("6", {
  kind: "thread",
  draft: {
    kind: "thread",
    parts: [
      { text: "Five things I'd tell myself before the first launch." },
      { text: "1. Write the changelog before the code. It keeps the scope honest." },
      { text: "2. Ship to ten people you can call, not a thousand you can't." },
      { text: "3. Price on day one. Free users teach you about free." },
      { text: "4. Keep a list of what you said no to, and why." }
    ]
  },
  why: "Your threads on launching get saved twice as often as your posts.",
  expiresAt: ago(-hours(2))
})

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const VISUAL = suggestion("7", {
  kind: "visual",
  draft: {
    kind: "visual",
    caption: "Our signup flow, before and after the cut.",
    brief: "Two phone screens side by side: six onboarding steps on the left, two on the right, the cut steps greyed."
  },
  why: "Posts with an image of the product reach three times as far on this account.",
  suggestedAt: ago(-hours(4))
})

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const ARTICLE = suggestion("8", {
  kind: "article",
  draft: {
    kind: "article",
    title: "What a month of reading my own feed taught me",
    parts: [{
      text:
        "I kept every post I stopped on for a month, then read them back in one sitting.\n\nThe ones I remembered had a number, a name or a mistake in the first line. The rest blurred together.\n\nSo this month I'm writing the first line last."
    }]
  },
  why: "Your long posts on writing get read to the end more than anything else you post.",
  suggestedAt: ago(-hours(30))
})

/**
 * A post the user changed and left the agent a note on.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const POST_EDITED = suggestion("9", {
  kind: "post",
  draft: {
    kind: "post",
    text: "Typed errors aren't about catching more bugs. They're about knowing what can go wrong before you call it."
  },
  yourDraft: {
    kind: "post",
    text: "Typed errors don't catch more bugs. They tell you what can go wrong before you call the function."
  },
  lastNote: "Fewer \"aren't about\" openings. Say the point first.",
  suggestedAt: ago(-hours(6))
})

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const ACTIVITY: ReadonlyArray<ActivityItem> = [
  {
    kind: "action",
    at: ago(minutes(6)),
    action: "reply",
    post: TEXT_POST,
    person: null,
    text: "Same here: the error channel is the docs."
  },
  { kind: "read", at: ago(minutes(9)), dwellMs: 42_000, post: TEXT_POST },
  { kind: "action", at: ago(minutes(11)), action: "like", post: LINK_POST, person: null, text: null },
  { kind: "search", at: ago(minutes(20)), query: "effect schema", product: "Top" },
  {
    kind: "click",
    at: ago(minutes(24)),
    click: "externalLink",
    post: LINK_POST,
    href: "https://effect.website/docs",
    label: null
  },
  { kind: "video", at: ago(minutes(31)), post: REPLY_POST, plays: 1, furthestS: 42, durationS: 65, ended: false },
  { kind: "action", at: ago(minutes(40)), action: "follow", post: null, person: REPLY_POST.author, text: null }
]

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const SESSION = new BrowsingSession({
  startedAt: ago(minutes(42)),
  endedAt: ago(minutes(6)),
  pages: 14,
  read: 38,
  engaged: 5,
  style: "reading",
  engagedShare: 0.13
})

const LAST_CYCLE = {
  id: CycleId.make("cycle_01jf8zq3m27ab8c4d5e6f7g8h1"),
  finishedAt: ago(hours(2)),
  summary:
    "Three reply windows open on Effect posts, and Mira asked you a question last night.\nTwo posts are drafted for the evening."
}

/**
 * Today's brief for two accounts.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const BRIEF_FACTS: ReadonlyArray<BriefFacts> = [
  new BriefFacts({
    accountId: PERSONAL.id,
    day: "2026-12-11",
    sections: [
      {
        kind: "people",
        title: "People to look at",
        items: [
          { text: "@mira_builds asked how you test typed errors, 9 hours ago." },
          { text: "@kaito_dev followed you after your thread on schemas." }
        ]
      },
      {
        kind: "results",
        title: "Your results",
        items: [{ text: "Your post on error channels reached 12,400 people, three times your usual." }]
      },
      { kind: "waiting", title: "Waiting for you", items: [{ text: "3 replies and 2 posts to look at." }] }
    ],
    lastCycle: LAST_CYCLE
  }),
  new BriefFacts({
    accountId: PRODUCT.id,
    day: "2026-12-11",
    sections: [
      {
        kind: "trends",
        title: "Trends",
        items: [{ text: "Onboarding teardowns are up this week among the accounts you read." }]
      }
    ],
    lastCycle: null
  })
]

const cycle = (id: string, fields: Partial<ConstructorParameters<typeof Cycle>[0]>) =>
  new Cycle({
    id: CycleId.make(`cycle_01jf8zq3m27ab8c4d5e6f7g8h${id}`),
    trigger: "automation",
    client: "T3 Code 0.4.2",
    status: "finished",
    since: ago(hours(14)),
    startedAt: ago(hours(2)),
    finishedAt: ago(hours(2) - minutes(4)),
    summary: null,
    counts: null,
    ...fields
  })

const COUNTS = {
  accounts: [
    {
      accountId: PERSONAL.id,
      suggestions: { created: 8, updated: 2, withdrawn: 1 },
      memory: { written: 2, promoted: 0, retired: 0 }
    },
    {
      accountId: PRODUCT.id,
      suggestions: { created: 4, updated: 0, withdrawn: 0 },
      memory: { written: 0, promoted: 1, retired: 0 }
    }
  ]
}

/**
 * One cycle of each ending, and one with a long summary.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const CYCLES = {
  finished: cycle("3", {
    summary: "Eight replies for the morning and four posts for Namera's launch week.",
    counts: COUNTS
  }),
  running: cycle("4", { trigger: "manual", status: "running", startedAt: ago(minutes(3)), finishedAt: null }),
  abandoned: cycle("5", { status: "abandoned", startedAt: ago(hours(30)), finishedAt: null }),
  long: cycle("6", {
    trigger: "weekly",
    client: "Claude Code 2.1.0",
    startedAt: ago(hours(50)),
    finishedAt: ago(hours(50) - minutes(11)),
    counts: COUNTS,
    summary: [
      "The week in short: replies did the work. 41 replies brought 63 of the 88 new followers.",
      "",
      "What worked: question hooks, posts with code screenshots on weekdays, and the thread on error channels.",
      "What didn't: two posts on pricing got little reach; they were posted after 22:00.",
      "",
      "Next week: three posts on Effect schemas, one thread on testing, and replies to the Effect community first."
    ].join("\n")
  })
} as const
