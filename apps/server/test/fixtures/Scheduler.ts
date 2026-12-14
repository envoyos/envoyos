import { Config, Cron } from "effect"

/** @internal */
export const scheduler = {
  id: "sample",
  scheduler: {
    enabled: Config.Boolean("SAMPLE_SCHEDULES_ENABLED").pipe(Config.withDefault(true)),
    schedules: [{ name: "sample.capture.resume", cron: Cron.parseUnsafe("*/2 * * * *", "UTC") }]
  }
}
