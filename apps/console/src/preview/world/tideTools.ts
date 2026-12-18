/**
 * Snapshot of the tool declarations in Tide's release manifest. Keep preview independent of the app checkout.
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

/** @internal */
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
