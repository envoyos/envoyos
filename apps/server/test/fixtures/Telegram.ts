/**
 * Two independently installed applications share one test bot and one operation name.
 * @stability unstable
 * @since 0.0.1
 */
import type { Installation } from "@envoyos/applications/Registry"
import { InstallationId } from "@envoyos/sdk/Identifiers"
import { make } from "@envoyos/sdk/Jobs"
import { TelegramInput } from "@envoyos/sdk/Telegram"
import { Schema } from "effect"
import { randomUUID } from "node:crypto"

/** @internal */
export function botApp(slug: string): Installation {
  const grants = ["jobs.run", "telegram.commands", "notifications.send"]

  return {
    id: InstallationId.make(randomUUID()),
    slug,
    name: null,
    lockedName: null,
    publisher: "test",
    credential: randomUUID(),
    proofKey: null,
    digest: "test",
    revision: 1,
    restoring: null,
    restoreReceipt: null,
    restoreGeneration: 1,
    healthy: true,
    lastUsed: null,
    status: "active",
    origin: "https://" + slug + ".os.localhost",
    grants,
    release: {
      manifest: {
        format: 1,
        id: slug,
        profile: "background",
        name: slug,
        description: "Bot test",
        version: "1.0.0",
        capabilities: { required: grants, optional: [] },
        notifications: ["review"],
        telegram: [{ command: "create", job: "telegram.create" }],
        jobs: [make({
          name: "telegram.create",
          version: 1,
          attempts: 2,
          timeout: 60000,
          concurrency: 1,
          input: TelegramInput,
          output: Schema.Struct({ id: Schema.String }),
          capabilities: ["telegram.commands"]
        })]
      },
      manifestDigest: "test",
      format: 1,
      issued: 0,
      image: "test",
      apiMajor: 1,
      schema: { min: 1, max: 1 },
      features: ["http"],
      version: "1.0.0"
    }
  }
}
