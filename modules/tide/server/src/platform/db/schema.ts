// Every table, for drizzle-kit and the relations builder. The one module of platform/ that imports modules/.
export { accounts } from "../../modules/accounts/tables.ts"
export { actions, browsingSessions, clicks, searches, videoWatches, views } from "../../modules/activity/tables.ts"
export { modelSpend } from "../../modules/ai/tables.ts"
export {
  accountDaily,
  audienceBreakdown,
  audienceHourly,
  postAnalytics,
  videoDaily
} from "../../modules/analytics/tables.ts"
export { conversationMessages, conversations } from "../../modules/ask/tables.ts"
export { auditEvents } from "../../modules/audit/tables.ts"
export { morningBriefs } from "../../modules/brief/tables.ts"
export {
  captureOperations,
  captures,
  parseFailures,
  rebuilds,
  unknownOperations
} from "../../modules/capture/tables.ts"
export { cycles } from "../../modules/cycles/tables.ts"
export { devicePairings, devices } from "../../modules/devices/tables.ts"
export { interactions, xNotifications } from "../../modules/engagement/tables.ts"
export { experiments } from "../../modules/experiments/tables.ts"
export { accountHealthDaily } from "../../modules/health/tables.ts"
export { storedMedia } from "../../modules/media/tables.ts"
export { memory, memoryEvents } from "../../modules/memory/tables.ts"
export { notificationLog } from "../../modules/notifications/tables.ts"
export {
  people,
  peopleSnapshots,
  peopleStats,
  recommendations,
  relationshipChanges,
  relationshipHistory,
  relationships
} from "../../modules/people/tables.ts"
export { reminders } from "../../modules/plan/tables.ts"
export { postMetrics, posts, postStates, sightings } from "../../modules/posts/tables.ts"
export { settings } from "../../modules/settings/tables.ts"
export { suggestionEvents, suggestions } from "../../modules/suggestions/tables.ts"
export { postTags } from "../../modules/tags/tables.ts"
export { telegramActions, telegramLinkCodes, telegramLinks } from "../../modules/telegram/tables.ts"
export { trends } from "../../modules/trends/tables.ts"
export { users } from "../../modules/users/tables.ts"
export { replyWindows } from "../../modules/windows/tables.ts"
export { idempotencyKeys } from "../http/tables.ts"
