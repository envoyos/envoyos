/**
 * Snapshot of the tool and content declarations in Tide's release manifest. Keep preview independent of the app checkout.
 * @stability unstable
 * @since 0.0.1
 */
const tools = [
  [
    "tide.cycle_start",
    "write",
    "Start here: what is new per account since the last cycle, and its maxNewSuggestions. CycleRunning: stop and say which runs."
  ],
  [
    "tide.cycle_finish",
    "write",
    "Finish with a summary of at most 8 markdown lines (new, written, learned, needs the owner); sent to the owner."
  ],
  [
    "tide.context_get",
    "read",
    "An account's context (brief, rules, proposed memory, feedback, people, last cycle). Read it before writing for the account."
  ],
  [
    "tide.memory_list",
    "read",
    "Memory entries, newest first, filtered by scope, account, person, post, kind, status or field."
  ],
  [
    "tide.memory_write",
    "write",
    "Write memory; its status says active or proposed. source chat needs quote (the owner's words)."
  ],
  [
    "tide.memory_update",
    "write",
    "One change: text or data (edit your own proposal), signal with evidence (reinforce or contradict), or status active (promote; NotEnoughSignals before seenCount 3)."
  ],
  [
    "tide.memory_retire",
    "write",
    "Retire an entry with why. One the owner wrote stays active with a retire proposal for them."
  ],
  [
    "tide.posts_since",
    "read",
    "Posts the account saw, with source, age and open suggestion. q and author search; sort growing for what is moving."
  ],
  [
    "tide.posts_get",
    "read",
    "Posts in full by id; thread true adds the conversation around each. Own posts come with their story."
  ],
  [
    "tide.people_get",
    "read",
    "A person: profile, relations, memory and recent interactions (one account's, given account)."
  ],
  [
    "tide.people_search",
    "read",
    "People by q (handle, name, bio), by an account's list, or by circle. Give one of them."
  ],
  [
    "tide.people_waiting",
    "read",
    "People waiting on the account: their oldest unanswered reply, mention or quote this week, closest circle first, with 30-day replies both ways."
  ],
  [
    "tide.mentions_since",
    "read",
    "Replies, mentions and quotes of the account, newest first, answered or not."
  ],
  [
    "tide.trends_list",
    "read",
    "Trends X showed the account, its feed's mix, and how focused the feed is on its niche."
  ],
  [
    "tide.results",
    "read",
    "Own results by view: posts (repurposable; today: every account's, no account needed), byTag and sources (days 28 or 90), bestTimes, growth, health."
  ],
  [
    "tide.suggestions_create",
    "write",
    "Suggest something for the owner to post by hand. Each kind's draft fields: tide.guide (topic kinds). reply, mentionReply and quote name targetPostId; an open one fails Conflict openTarget with existingId (update that). Read related; dryRun saves nothing."
  ],
  [
    "tide.suggestions_update",
    "write",
    "Revise your proposed suggestion. Conflict editedByOwner: the owner changed it, leave it."
  ],
  [
    "tide.suggestions_withdraw",
    "write",
    "Withdraw your proposal that no longer makes sense (target gone, topic passed, already said), with why."
  ],
  [
    "tide.suggestions_list",
    "read",
    "Suggestions newest first, by account, ids, status, kind, priority, cycle or experiment; full items carry their match and outcome."
  ],
  [
    "tide.suggestions_feedback",
    "read",
    "The owner's answers since your cycle's since: skips with reasons, edits, notes, posts and outcomes."
  ],
  [
    "tide.posted_confirm",
    "write",
    "Confirm an unsure match: the suggestion became this candidate post. Only when the text leaves no doubt; say why."
  ],
  [
    "tide.posted_reject",
    "write",
    "Reject a candidate post for a suggestion: it is not what the suggestion became."
  ],
  [
    "tide.media_upload_url",
    "write",
    "A URL to PUT an image for a suggestion (PNG, JPEG, WebP up to 5 MB, GIF up to 15 MB); then tide.media_confirm."
  ],
  [
    "tide.media_confirm",
    "write",
    "Attach an uploaded image to the suggestion's draft (part: a thread's part, 0 by default)."
  ],
  [
    "tide.experiment_start",
    "write",
    "Start an experiment on an account: a question, a variable and 2 or 3 arms (time: morning, afternoon, evening). Conflict experimentRunning: one runs (existingId)."
  ],
  [
    "tide.experiment_finish",
    "write",
    "Finish a running experiment with your verdict; lesson goes to memory with its posts as evidence."
  ],
  [
    "tide.guide",
    "read",
    "Read safety first. Load a Tide skill, X ranking guidance or suggestion draft fields by topic."
  ]
] as const

/**
 * Tide's tools with their access level, as the release manifest declares them.
 * @internal
 */
export const tideTools = tools.map(([name, access, description]) => ({
  id: name,
  app: "tide",
  revision: 1,
  kind: "Tool",
  section: "Tools",
  name,
  access,
  description
}))

const content = [
  [
    "Resource",
    "tide.resource.safety",
    "Rules for handling captured posts, private information and actions on X."
  ],
  [
    "Resource",
    "tide.resource.x-algorithm",
    "How X ranks posts and what to consider when drafting."
  ],
  [
    "Resource",
    "tide.resource.kinds",
    "Required fields and draft formats for each kind of Tide suggestion."
  ],
  [
    "Prompt",
    "tide.prompt.draft-post",
    "Draft a post in the account’s voice and suggest an alternative opening."
  ],
  [
    "Prompt",
    "tide.prompt.review-mentions",
    "Find unanswered mentions and draft replies for review."
  ],
  [
    "Prompt",
    "tide.prompt.weekly-review",
    "Review the week’s results and suggest one experiment."
  ],
  [
    "Skill",
    "tide.skill.tide-chat",
    "Work with the owner on their X accounts in conversation: draft something they ask for, remember what they tell you, answer questions from tide's data. Use when the owner talks to you about tide outside a scheduled cycle. Requires Tide write tools."
  ],
  [
    "Skill",
    "tide.skill.tide-cycle",
    "Run one tide cycle: learn from the owner's feedback, read what is new on X, and leave suggestions for each account. Use for the 12-hour automation, 'run a cycle', or /tide-cycle. Requires Tide write tools."
  ],
  [
    "Skill",
    "tide.skill.tide-weekly",
    "Run tide's weekly review: what worked this week, lessons to keep or drop, brief changes to propose, and next week's focus. Use for the Sunday automation or /tide-weekly. Requires Tide write tools."
  ]
] as const

/**
 * Tide's prompts and resources, as the release manifest declares them.
 * @internal
 */
export const tideContent = content.map(([kind, name, description]) => ({
  id: name,
  app: "tide",
  revision: 1,
  kind,
  section: kind + "s",
  name,
  access: "read",
  description
}))
