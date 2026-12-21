/**
 * Copy and availability of the actions on one schedule.
 * @stability unstable
 * @since 0.0.1
 */
import type { RecordAction } from "../../../lib/recordAction.ts"
import type { Schedule } from "./schedule.ts"

/**
 * Pause, resume and run now. A finished schedule has no next run to pause, and a job that is not safe to repeat
 * cannot run on demand.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const scheduleActions = {
  pause: {
    label: "Pause schedule",
    receipt: "Schedule paused",
    danger: false,
    available: (schedule) => !schedule.deleted && !schedule.paused && schedule.nextAt !== null
  },
  resume: {
    label: "Resume schedule",
    receipt: "Schedule resumed",
    danger: false,
    available: (schedule) => !schedule.deleted && schedule.paused
  },
  trigger: {
    label: "Run now",
    receipt: "Run requested",
    danger: false,
    available: (schedule) => !schedule.deleted && !schedule.paused && schedule.retrySafe === true
  }
} satisfies Record<string, RecordAction<Schedule>>
