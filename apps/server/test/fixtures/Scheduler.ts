import { Config, Cron, Layer } from "effect"

import type { ApplicationModule } from "../../src/modules/Applications.ts"

/** @internal */
export const scheduler: ApplicationModule = {
  id: "sample",
  scheduler: {
    enabled: Config.Boolean("SAMPLE_SCHEDULES_ENABLED").pipe(Config.withDefault(true)),
    schedules: [{ name: "sample.capture.resume", cron: Cron.parseUnsafe("*/2 * * * *", "UTC") }]
  },
  runtime: () => ({ routes: Layer.empty, worker: Layer.empty, scheduler: Layer.empty, mcpServices: Layer.empty })
}
