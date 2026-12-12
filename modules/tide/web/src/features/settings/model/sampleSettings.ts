// The settings a screen's skeleton is measured from while the real ones load.
import { DEFAULT_NOTIFICATIONS, Settings } from "@envoyos/tide-domain/settings/Settings"

export const SAMPLE_SETTINGS = new Settings({
  timeZone: "Europe/London",
  quietHours: { from: "23:00", to: "07:00" },
  notifications: DEFAULT_NOTIFICATIONS
})
