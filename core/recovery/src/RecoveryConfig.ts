/**
 * Settings for external backup evidence, read once when the layer builds.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Config, Context, Effect, Layer, Schema } from "effect"

/**
 * External backup settings:
 * - `repositories` are the `BACKUP_REPORTS` repository names whose reports this process reads. None by default.
 * - `reportDirectory` is `BACKUP_REPORT_DIR`, where the host writes those reports.
 * - `managedArchive` is whether `ARCHIVE_ACCESS_KEY_ID` is set, so the Core repository also reports a replica.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class RecoveryConfig extends Context.Service<RecoveryConfig, {
  readonly repositories: ReadonlyArray<string>
  readonly reportDirectory: string
  readonly managedArchive: boolean
}>()("@envoyos/recovery/RecoveryConfig") {
  static readonly layer = Layer.effect(
    RecoveryConfig,
    Effect.gen(function*() {
      const repositories = yield* Config.schema(
        Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9-]{0,31}(,[a-z][a-z0-9-]{0,31}){0,31}$/)),
        "BACKUP_REPORTS"
      ).pipe(Config.withDefault(""))
      const reportDirectory = yield* Config.NonEmptyString("BACKUP_REPORT_DIR").pipe(
        Config.withDefault("/run/backup-reports")
      )
      const managedArchive = yield* Config.String("ARCHIVE_ACCESS_KEY_ID").pipe(
        Config.withDefault(""),
        Config.map(Boolean)
      )

      return {
        repositories: repositories ? [...new Set(repositories.split(","))] : [],
        reportDirectory,
        managedArchive
      }
    })
  )
}
