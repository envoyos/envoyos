/**
 * Summarize one idle or load sample directory written by `sample.sh` into `summary.json` beside the raw files.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { Effect, FileSystem, Schema } from "effect"

import { summarize } from "./Summary.ts"

class ReportUsage extends Schema.TaggedError<ReportUsage>("@envoyos/scripts/perf/ReportUsage")("ReportUsage", {
  message: Schema.String
}) {}

const program = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const [dir, ...extra] = process.argv.slice(2)
  if (!dir || extra.length) {
    return yield* new ReportUsage({ message: "Pass one sample directory, such as pnpm perf:idle <directory>." })
  }

  const read = (file: string) => fs.readFileString(dir + "/" + file + ".txt")
  const summary = yield* summarize({
    cgroups: yield* read("cgroups"),
    database: yield* read("database"),
    probes: yield* read("probes"),
    calibration: yield* read("calibration")
  })

  yield* fs.writeFileString(dir + "/summary.json", JSON.stringify(summary, null, 2) + "\n")
})

program.pipe(Effect.provide(NodeServices.layer), NodeRuntime.runMain)
