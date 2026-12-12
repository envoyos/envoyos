// The features' services, for every role.
import * as Layer from "effect/Layer"
import { AccountOverviews } from "../modules/accounts/AccountOverviews.ts"
import { Accounts } from "../modules/accounts/Accounts.ts"
import { Activity } from "../modules/activity/Activity.ts"
import { ActivityLog } from "../modules/activity/ActivityLog.ts"
import { ModelJobs } from "../modules/ai/ModelJobs.ts"
import { Spend } from "../modules/ai/Spend.ts"
import { Alerts } from "../modules/alerts/Alerts.ts"
import { DriftAlerts } from "../modules/alerts/DriftAlerts.ts"
import { DriftTriage } from "../modules/alerts/DriftTriage.ts"
import { Analytics } from "../modules/analytics/Analytics.ts"
import { Ask } from "../modules/ask/Ask.ts"
import { AskAngles } from "../modules/ask/AskAngles.ts"
import { AskNotes } from "../modules/ask/AskNotes.ts"
import { AskSubjects } from "../modules/ask/AskSubjects.ts"
import { Conversations } from "../modules/ask/Conversations.ts"
import { DraftCheck } from "../modules/ask/DraftCheck.ts"
import { Screenshots } from "../modules/ask/Screenshots.ts"
import { Titles } from "../modules/ask/Titles.ts"
import { AuditLog } from "../modules/audit/AuditLog.ts"
import { LiveCredentialsLive } from "../modules/auth/Authentication.ts"
import { MorningBrief } from "../modules/brief/MorningBrief.ts"
import { MorningBriefText } from "../modules/brief/MorningBriefText.ts"
import { CaptureParsing } from "../modules/capture/CaptureParsing.ts"
import { CaptureRestore } from "../modules/capture/CaptureRestore.ts"
import { Captures } from "../modules/capture/Captures.ts"
import { Rebuilds } from "../modules/capture/Rebuilds.ts"
import { Cycles } from "../modules/cycles/Cycles.ts"
import { LightRefresh } from "../modules/cycles/LightRefresh.ts"
import { Devices } from "../modules/devices/Devices.ts"
import { Engagement } from "../modules/engagement/Engagement.ts"
import { LiveEvents } from "../modules/events/LiveEvents.ts"
import { ExperimentArms } from "../modules/experiments/ExperimentArms.ts"
import { Experiments } from "../modules/experiments/Experiments.ts"
import { Feeds } from "../modules/feeds/Feeds.ts"
import { HealthDaily } from "../modules/health/HealthDaily.ts"
import { HealthExplain } from "../modules/health/HealthExplain.ts"
import { Library } from "../modules/library/Library.ts"
import { StoredMedia } from "../modules/media/StoredMedia.ts"
import { Memory } from "../modules/memory/Memory.ts"
import { MemoryContext } from "../modules/memory/MemoryContext.ts"
import { MemoryReads } from "../modules/memory/MemoryReads.ts"
import { Mentions } from "../modules/mentions/Mentions.ts"
import { Notifications } from "../modules/notifications/Notifications.ts"
import { Overlay } from "../modules/overlay/Overlay.ts"
import { Directory } from "../modules/people/Directory.ts"
import { People } from "../modules/people/People.ts"
import { PeopleLists } from "../modules/people/PeopleLists.ts"
import { PeopleStats } from "../modules/people/PeopleStats.ts"
import { PersonSummaries } from "../modules/people/PersonSummaries.ts"
import { Plans } from "../modules/plan/Plans.ts"
import { PostCards } from "../modules/posts/PostCards.ts"
import { Posts } from "../modules/posts/Posts.ts"
import { MatchJudge } from "../modules/publishing/MatchJudge.ts"
import { Publishing } from "../modules/publishing/Publishing.ts"
import { Reminders } from "../modules/reminders/Reminders.ts"
import { Progress } from "../modules/results/Progress.ts"
import { Results } from "../modules/results/Results.ts"
import { WhatWorks } from "../modules/results/WhatWorks.ts"
import { UserSettings } from "../modules/settings/UserSettings.ts"
import { FeedbackReasons } from "../modules/suggestions/FeedbackReasons.ts"
import { Posting } from "../modules/suggestions/Posting.ts"
import { Related } from "../modules/suggestions/Related.ts"
import { SuggestionFeedback } from "../modules/suggestions/SuggestionFeedback.ts"
import { SuggestionMedia } from "../modules/suggestions/SuggestionMedia.ts"
import { Suggestions } from "../modules/suggestions/Suggestions.ts"
import { SuggestionTags } from "../modules/suggestions/SuggestionTags.ts"
import { Tagger } from "../modules/tags/Tagger.ts"
import { Tags } from "../modules/tags/Tags.ts"
import { AskChat } from "../modules/telegram/AskChat.ts"
import { BotReplies } from "../modules/telegram/BotReplies.ts"
import { MatchAsk } from "../modules/telegram/Matches.ts"
import { TelegramActions } from "../modules/telegram/TelegramActions.ts"
import { TelegramConfig } from "../modules/telegram/TelegramConfig.ts"
import { TelegramLinks } from "../modules/telegram/TelegramLinks.ts"
import { Topics } from "../modules/topics/Topics.ts"
import { Trends } from "../modules/trends/Trends.ts"
import { Users } from "../modules/users/Users.ts"
import { ReplyWindows } from "../modules/windows/ReplyWindows.ts"
import { WindowClaims } from "../modules/windows/WindowClaims.ts"
import { Callers } from "../platform/http/Caller.ts"

// What the web app and the agent read: the captures turned into answers.
const ReadsLive = Layer.mergeAll(
  AccountOverviews.layer,
  ActivityLog.layer,
  Library.layer,
  Directory.layer,
  Mentions.layer,
  Results.layer,
  Feeds.layer,
  Progress.layer,
  HealthDaily.layer,
  Overlay.layer
).pipe(
  Layer.provideMerge(PeopleLists.layer),
  Layer.provideMerge(Topics.layer)
)

// The suggestion loop: suggestions and their images, plans, and the context agents read (which reads the feedback).
// The morning brief sits with Telegram below, beside the cycles it reads.
const LoopLive = Layer.mergeAll(
  SuggestionMedia.layer,
  SuggestionFeedback.layer,
  MemoryContext.layer.pipe(Layer.provide(SuggestionFeedback.layer)),
  Plans.layer,
  WhatWorks.layer,
  Tags.layer,
  Experiments.layer
).pipe(Layer.provideMerge(ReadsLive))

// The server's models: spend and caps, and the one-shot jobs on them.
const ModelsFeaturesLive = ModelJobs.layer.pipe(Layer.provideMerge(Spend.layer))

// Ask tide: conversations, runs on the agent's tools, angles kept, titles, notes, screenshots and draft checks.
const AskLive = Layer.mergeAll(Ask.layer, AskAngles.layer, DraftCheck.layer).pipe(
  Layer.provideMerge(Layer.mergeAll(Titles.layer, AskNotes.layer, AskSubjects.layer)),
  Layer.provideMerge(Layer.mergeAll(Conversations.layer, Screenshots.layer))
)

// The jobs on the server's models, and Ask.
const ModelJobsLive = Layer.mergeAll(
  AskLive,
  MatchJudge.layer,
  FeedbackReasons.layer,
  Tagger.layer,
  PersonSummaries.layer,
  MorningBriefText.layer,
  DriftTriage.layer,
  LightRefresh.layer,
  ReplyWindows.layer,
  HealthExplain.layer
).pipe(
  Layer.provideMerge(ModelsFeaturesLive)
)

// The bot consumes the same Ask, spend and growth services as the web app. Notifications only need the
// outbound chat adapter, so a model job can send an alert without depending on the bot that handles replies.
const NotifyFeaturesLive = Layer.mergeAll(BotReplies.layer, AskChat.layer).pipe(
  Layer.provideMerge(Layer.mergeAll(Alerts.layer, DriftAlerts.layer, ModelJobsLive)),
  // The morning brief carries the last cycle's summary.
  Layer.provideMerge(MorningBrief.layer),
  Layer.provideMerge(Cycles.layer),
  Layer.provideMerge(Reminders.layer),
  Layer.provideMerge(MatchAsk.layer),
  Layer.provideMerge(Notifications.layer),
  Layer.provideMerge(TelegramActions.layer),
  Layer.provideMerge(TelegramLinks.layer),
  Layer.provideMerge(TelegramConfig.layer),
  Layer.provideMerge(LoopLive)
)

/**
 * Every feature's services, wired to each other, over the platform.
 *
 * @stability experimental
 * @category operations
 * @since 0.0.1
 */
export const FeaturesLive = Layer.mergeAll(
  NotifyFeaturesLive,
  // Who calls, their session or device checked by the auth module.
  Callers.layer.pipe(Layer.provideMerge(LiveCredentialsLive))
).pipe(
  Layer.provideMerge(Layer.mergeAll(Captures.layer, Rebuilds.layer, CaptureRestore.layer)),
  Layer.provideMerge(CaptureParsing.layer),
  // Parsing a capture matches the accounts' posts to their suggestions.
  Layer.provideMerge(Publishing.layer),
  Layer.provideMerge(Layer.mergeAll(Suggestions.layer, SuggestionTags.layer, Posting.layer, Memory.layer)),
  Layer.provideMerge(Layer.mergeAll(Related.layer, ExperimentArms.layer)),
  // Parsing a capture refreshes who waits on the accounts and claims the reply windows its posts open.
  Layer.provideMerge(Layer.mergeAll(PeopleStats.layer, WindowClaims.layer)),
  Layer.provideMerge(PostCards.layer),
  Layer.provideMerge(
    Layer.mergeAll(
      Accounts.layer,
      MemoryReads.layer,
      UserSettings.layer,
      Posts.layer,
      People.layer,
      Activity.layer,
      Engagement.layer,
      Analytics.layer,
      Trends.layer,
      StoredMedia.layer
    )
  ),
  Layer.provideMerge(Layer.mergeAll(Devices.layer, Users.layer)),
  Layer.provideMerge(Layer.mergeAll(AuditLog.layer, LiveEvents.layer))
)
