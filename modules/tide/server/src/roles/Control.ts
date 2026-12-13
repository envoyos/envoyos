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
import { ActionsSweepCron } from "../modules/telegram/TelegramActions.ts"
import { IdempotencySweep } from "../platform/http/Idempotency.ts"
import { whenScheduled } from "./Schedules.ts"

const crons = [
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
] as const

/**
 * The operator view and cluster scheduler share one list.
 *
 * @stability experimental
 * @category models
 * @since 0.0.1
 */
export const schedules = crons.map((entry) => entry.schedule)

/**
 * The singletons and crons.
 *
 * @stability experimental
 * @category operations
 * @since 0.0.1
 */
export const ControlLive = whenScheduled(Layer.mergeAll(...crons))
