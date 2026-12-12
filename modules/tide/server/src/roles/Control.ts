import * as Layer from "effect/Layer"
import { BriefCron, CaptureNudgeCron, ProposalsCron, ResultsAlertsCron, XChangedCron } from "../modules/alerts/Crons.ts"
import { BriefTextCron } from "../modules/brief/MorningBriefText.ts"
import { CapturesRetentionCron, ResumeCaptures } from "../modules/capture/RetentionCron.ts"
import { MissedCyclesCron } from "../modules/cycles/MissedCycles.ts"
import { HealthDailyCron } from "../modules/health/HealthExplain.ts"
import { MemoryExpiryCron } from "../modules/memory/Crons.ts"
import { PeopleStatsCron } from "../modules/people/Crons.ts"
import { PersonSummariesCron } from "../modules/people/PersonSummaries.ts"
import { FeedbackReasonsCron, SuggestionMediaCleanupCron, SuggestionsExpiryCron } from "../modules/suggestions/Crons.ts"
import { TaggerCron } from "../modules/tags/Tagger.ts"
import { BotInteractionsLive } from "../modules/telegram/Bot.ts"
import { ChatHandlerLive } from "../modules/telegram/Chat.ts"
import { TelegramPolling } from "../modules/telegram/Telegram.ts"
import { ActionsSweepCron } from "../modules/telegram/TelegramActions.ts"
import { IdempotencySweep } from "../platform/http/Idempotency.ts"
import { whenScheduled } from "./Schedules.ts"

const Sweeps = whenScheduled(Layer.mergeAll(
  ActionsSweepCron,
  IdempotencySweep,
  CapturesRetentionCron,
  ResumeCaptures,
  SuggestionsExpiryCron,
  SuggestionMediaCleanupCron,
  MemoryExpiryCron,
  BriefCron,
  ProposalsCron,
  ResultsAlertsCron,
  CaptureNudgeCron,
  XChangedCron,
  MissedCyclesCron,
  FeedbackReasonsCron,
  TaggerCron,
  PersonSummariesCron,
  BriefTextCron,
  PeopleStatsCron,
  HealthDailyCron
))

// The bot: Telegram's updates, by long polling, answered by the bot's buttons, commands and replies.
const TelegramBotLive = TelegramPolling.pipe(Layer.provide(Layer.merge(BotInteractionsLive, ChatHandlerLive)))

/**
 * The singletons and crons.
 *
 * @stability experimental
 * @category operations
 * @since 0.0.1
 */
export const ControlLive = Layer.mergeAll(Sweeps, TelegramBotLive)
