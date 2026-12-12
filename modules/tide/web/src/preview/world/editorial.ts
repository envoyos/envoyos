// Local examples for the preview. The recording supplies the posts, their authors and the account context.
import type { Draft } from "@envoyos/tide-domain/suggestions/Draft"
import type { SuggestionKind } from "@envoyos/tide-domain/suggestions/Kinds"

const PERSONAL = [
  "the hardest part of building for three x accounts is remembering which conversations i left halfway through. my inbox now starts with those.",
  "i moved one .every() after a .map() today. turns out i was waiting on the first post before asking for the second. painfully obvious once i added 300ms of latency.",
  "the first thing i check in a new dev tool is what happens when i hit ctrl+c halfway through the setup.",
  "one underrated use for a browser extension: save the post i spent 40 seconds reading and forgot to bookmark."
]
const WALLET = [
  "An agent needs to pay a $12 invoice. Which permission would you give it: access to your wallet, or permission to send $12 to one address before Friday?",
  "A spending limit needs a clock. $100 per transaction still lets a buggy loop spend $1,000 in ten calls.",
  "We keep coming back to one test for agent wallets. Can you revoke the agent’s key while keeping your own account and address?",
  "The transaction requested a swap. The balance changes also show a transfer to a second address. Which one should your policy check?"
]
const MARKETS = [
  "Two people can buy the same stock at the same price and have very different returns in their local currency. How do you track the FX part?",
  "What’s the first number you look for on a trade confirmation? Ours is the total paid, including fees.",
  "A watchlist tells you what you liked. A note next to the price tells you why you liked it. A month later, which one is more useful?",
  "A limit order at $50 can fill at $49.80. It can also sit there all day. The limit is a price constraint, not a promise of execution."
]

const voices = {
  personal: {
    posts: PERSONAL,
    reasons: [
      "Start with the problem that made you build the inbox.",
      "The 300ms delay is a debugging trick other developers can try.",
      "Ask tool authors what happens when setup stops halfway through.",
      "A missed bookmark explains the value of reading history."
    ],
    why: "A concrete detail from building tide gives other developers something to try.",
    title: "How one slow request turned into a slow page",
    parts: [
      "i added a 300ms delay to my local api and watched a page take several seconds to load.",
      "the readiness check stopped at the first unfinished request. that also meant the next request never started.",
      "reading every post first and checking readiness second let the requests run together. the giveaway was the staircase in the network tab."
    ],
    visual:
      "Compare two network traces at the same scale. Put the staggered requests above the parallel ones and mark when the first reply appears.",
    brief:
      "The conversations around agent wallets are getting specific. Start with the question of who can move funds, then share a small example from the implementation."
  },
  wallet: {
    posts: WALLET,
    reasons: [
      "An invoice puts a specific amount and deadline on the permission.",
      "Ten retries show the gap between a transaction limit and a daily cap.",
      "Key rotation is a useful test of who controls the wallet.",
      "The extra transfer shows why the final balance matters."
    ],
    why: "A concrete spending rule makes the wallet permissions easier to evaluate.",
    title: "What happens when an agent retries a payment?",
    parts: [
      "The agent sends a payment. The request times out. Should it try again?",
      "A timeout only tells you that the response didn’t arrive. Check the first transfer before signing a second one.",
      "Give every invoice a stable reference. A retry should look up that reference and return the original receipt if the transfer settled."
    ],
    visual:
      "Show one invoice, two requests with the same payment reference and a single receipt. Label the timeout between the requests.",
    brief:
      "Lead with a payment that times out. It gives developers a simple way to see where agent permissions end and transaction checks begin."
  },
  markets: {
    posts: MARKETS,
    reasons: [
      "Ask international investors how they separate currency changes from stock returns.",
      "The receipt makes fees easy to compare.",
      "Invite readers to share how they keep track of investment decisions.",
      "A price and a possible fill explain what a limit order guarantees."
    ],
    why: "A worked example answers a common question about the price on a receipt.",
    title: "Why the price you see can differ from the price you pay",
    parts: [
      "The last trade was $50. Why does the buy screen say $50.02?",
      "The last trade is history. The ask is the lowest price a seller is offering right now.",
      "Check how many shares are available at that price. A larger order may fill across several prices, so the receipt shows an average."
    ],
    visual:
      "Draw a three-row order book and highlight where a 12-share order fills. Show the average price underneath.",
    brief:
      "A few replies touch on spot trading. A short walkthrough of the order screen would help readers distinguish the last trade from the current ask."
  }
}

export const voiceFor = (handle: string) =>
  /namera/i.test(handle) ? voices.wallet : /bluechip/i.test(handle) ? voices.markets : voices.personal

// Match subjects, not post IDs, so a fresh recording can use the same examples.
const replies: ReadonlyArray<readonly [RegExp, string, string]> = [
  [
    /anthropic.*humans/i,
    "is the full conversation available? curious what the prompt was right before this.",
    "Ask for the context behind the quoted response."
  ],
  [
    /busy was the network/i,
    "how much of that activity came from returning wallets? would love to see that next to the transaction count.",
    "Separate repeat usage from one-off activity."
  ],
  [
    /grok bot.*watch/i,
    "does it still work if you leave your phone at home and just take the watch?",
    "Ask about a practical use for a standalone watch app."
  ],
  [
    /1m views/i,
    "did the extra views turn into signups? always curious how much of a spike like that sticks.",
    "Ask what happened after the spike in views."
  ],
  [/liquid glass/i, "tu préfères quoi, la lisibilité ou les animations ?", "Follow their comparison in French."],
  [/literally this/i, "what was the first thing that made it click for you?", "Ask for their own experience."],
  [
    /screenstudio|registrar/i,
    "did you have to apply for the name in advance or could you register it directly on day one?",
    "Clarify how early registration worked."
  ],
  [
    /spot.only|shorts or leverage/i,
    "yep, spot only. was it the order screen or the wording on the site that made you wonder about leverage?",
    "Find out where the distinction was unclear."
  ],
  [
    /move your usd/i,
    "thanks! still trying to figure out where the delay is. did you have to do anything on the bank side?",
    "They followed up about the transfer. Ask about the step you can compare."
  ],
  [
    /🐳|interested investor/i,
    "haha, what got you interested in onchain stocks in the first place?",
    "They shared some background. Let them tell you what they’re looking for."
  ],
  [
    /too early|lack of adoption/i,
    "what changed your mind about the timing? curious whether it was the tech getting better or users asking for it.",
    "Ask which signal made the timing feel right."
  ],
  [
    /wallet access|giving up control/i,
    "A useful starting point is one recipient, one token and an expiry. What’s the smallest set of permissions your agent needs?",
    "Give developers a concrete permission to try."
  ],
  [
    /execution polic|what a tx/i,
    "The interesting case for us is a swap that returns less than the minimum. Can the policy check the final balance delta?",
    "Connect execution checks to an order that a trader would recognize."
  ],
  [
    /contributed via/i,
    "Thanks for giving it a try! Was it clear when your contribution went through?",
    "Ask about the confirmation step while it’s fresh."
  ],
  [
    /quantum|smart account/i,
    "the part i’m most curious about is migration. can an existing account change its signer without changing its address?",
    "Focus on what an existing wallet owner would have to change."
  ],
  [
    /move money|employ my agents/i,
    "Would you start with a read-only agent that prepares the order and waits for your approval?",
    "Offer a smaller first step for someone hesitant to delegate."
  ],
  [
    /dgx|nvidia/i,
    "what would you run on them first? i keep doing the math on local inference vs renting a gpu.",
    "Ask which workload makes the hardware worthwhile."
  ],
  [
    /duet|proactive agent/i,
    "what happens when two connected tools disagree about whether a task is done?",
    "Ask about a failure case across tools."
  ],
  [
    /openrouter|usage limit|gemini/i,
    "how do you pick a fallback when the model you want hits its limit mid-task?",
    "Ask how a live session survives a model switch."
  ],
  [
    /early access|rolling out/i,
    "is access tied to the account or the device? trying to figure out whether to check desktop too.",
    "Clarify who can try the rollout."
  ],
  [
    /gta vi/i,
    "how much of that time went into side missions? i always get distracted before the next story mission.",
    "Keep the reply conversational."
  ],
  [
    /series a|funding rounds/i,
    "Which of these teams already has something people can try?",
    "Move from funding totals to products people can use."
  ],
  [
    /security and great user/i,
    "what’s one permission prompt you’d keep even if you could automate the whole flow?",
    "Ask where the team would keep a manual check."
  ],
  [
    /proud to run/i,
    "Glad to have you building on it. Which part of the integration should we document next?",
    "A partner can point out missing examples in the docs."
  ],
  [/🔥|🥷|🦋/, "🫡 appreciate you following along", "A short acknowledgment fits their reaction."],
  [/plz don/i, "haha fair, what would you do instead?", "Give them room to explain the objection."]
]

export const replyFor = (text: string) => {
  const match = replies.find(([pattern]) => pattern.test(text))
  if (match) return { angle: match[1], why: match[2] }
  if (!text.replace(/@\w+/g, "").trim()) return { angle: "🫡", why: "A reaction is enough for a media-only post." }
  const excerpt = text.replace(/https?:\/\/\S+|@\w+/g, "").trim().split(/[.!?\n]/)[0]
  return excerpt && excerpt.length > 10 && excerpt.length < 90 ?
    {
      angle: `“${excerpt}” caught my attention. what led you to that?`,
      why: "Pick up on their wording and ask for the story behind it."
    } :
    { angle: "which part would you try first?", why: "Ask for a concrete starting point." }
}

export function exampleFor(
  handle: string,
  kind: SuggestionKind,
  target: string,
  index: number
): { draft: Draft; why: string } {
  const { posts, reasons, title, parts, visual, why } = voiceFor(handle)
  const reply = replyFor(target)
  switch (kind) {
    case "reply":
    case "mentionReply":
      return { draft: { kind, angle: reply.angle }, why: reply.why }
    case "quote":
      return { draft: { kind, text: reply.angle }, why: reply.why }
    case "post":
      return { draft: { kind, text: posts[index % posts.length]! }, why: reasons[index % posts.length]! }
    case "thread":
      return { draft: { kind, parts: parts.map((text) => ({ text })) }, why }
    case "videoIdea":
      return {
        draft: { kind, hook: parts[0]!, beats: [parts[1]!, parts[2]!], length: "45 seconds" },
        why: "Show the two states side by side so the difference is visible."
      }
    case "article":
      return { draft: { kind, title, parts: parts.map((text) => ({ text })) }, why }
    case "visual":
      return {
        draft: { kind, brief: visual, caption: title },
        why: "The sequence is easier to follow in one annotated image."
      }
  }
}
