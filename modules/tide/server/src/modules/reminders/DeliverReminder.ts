import * as Schema from "effect/Schema"
import * as Workflow from "effect/workflow/Workflow"

/**
 * One reminder's delivery, keyed by the reminder: started when a suggestion is scheduled, it sleeps durably until the
 * reminder's time (past quiet hours and a pause), sends it, and survives restarts. Moving the reminder schedules a new
 * one; a reminder cancelled while it sleeps (the post was captured, the suggestion skipped or moved) ends it when it
 * wakes. Its handler is `DeliverReminderLive`.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const DeliverReminder = Workflow.make("tide.DeliverReminder", {
  payload: { userId: Schema.String, reminderId: Schema.String },
  idempotencyKey: ({ reminderId }) => reminderId
})
