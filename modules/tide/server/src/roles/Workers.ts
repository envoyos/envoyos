import * as Layer from "effect/Layer"
import { TriageDriftLive } from "../modules/alerts/DriftTriage.ts"
import { ParseCaptureLive } from "../modules/capture/ParseCapture.ts"
import { RebuildCapturesLive } from "../modules/capture/RebuildCaptures.ts"
import { CopyOwnMediaLive } from "../modules/media/CopyOwnMedia.ts"
import { JudgeMatchLive } from "../modules/publishing/MatchJudge.ts"
import { DeliverReminderLive } from "../modules/reminders/DeliverReminderLive.ts"
import { OpenReplyWindowLive } from "../modules/windows/OpenReplyWindow.ts"

/**
 * `ingest`'s entities and workflows: parsing each uploaded capture, rebuilding from stored captures, and copying the
 * user's own posts' images.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const IngestLive = Layer.mergeAll(ParseCaptureLive, RebuildCapturesLive, CopyOwnMediaLive)

/**
 * `notify`'s: each scheduled post's reminder, sleeping durably until its time, each unsure match judged, and each
 * drift alert triaged, and each reply window opened.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const NotifyLive = Layer.mergeAll(DeliverReminderLive, JudgeMatchLive, TriageDriftLive, OpenReplyWindowLive)
