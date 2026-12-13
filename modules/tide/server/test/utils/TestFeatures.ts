// The features' services as production wires them, over the test database and bucket and X's image servers in
// process (`TestHttp`), Telegram in memory (`ChatTest`) and recorded models (`RecordedModel`), for service-level tests, with the `ingest` and `notify`
// workers' workflows. Workflows run on Effect's
// in-memory engine: these tests call services, not the cluster (which `TestServer` runs), and move the test clock
// freely. Starting a workflow again with its key waits for the one running: `ParseCapture.execute({ userId,
// captureId })` after an upload awaits its parse.
import { ConfigProvider } from "effect"
import * as ChatTest from "effect/chat/ChatTest"
import * as Layer from "effect/Layer"
import * as WorkflowEngine from "effect/workflow/WorkflowEngine"
import { AppConfig } from "../../src/config/AppConfig.ts"
import { TideAccess } from "../../src/modules/auth/TideAccess.ts"
import type { Models } from "../../src/platform/models/Models.ts"
import { FeaturesLive } from "../../src/roles/Features.ts"
import { IngestLive, NotifyLive } from "../../src/roles/Workers.ts"
import { RecordedModel } from "./RecordedModel.ts"
import { TestHttp } from "./TestHttp.ts"
import { TestDatabase, TestObjectStorage } from "./TestStores.ts"

/** The features on `models`: `Models.layerOff` for a server without a key. */
export const testFeatures = <R, E>(models: Layer.Layer<Models | R, E>) =>
  Layer.merge(IngestLive, NotifyLive).pipe(
    Layer.provideMerge(FeaturesLive),
    Layer.provideMerge(
      Layer.mergeAll(
        TestDatabase,
        TestObjectStorage,
        AppConfig.layer("https://tide.os.localhost", "https://mcp.os.localhost/mcp"),
        Layer.mock(TideAccess, {}),
        WorkflowEngine.layerMemory,
        TestHttp,
        ChatTest.layer({ platform: "telegram" }),
        models
      )
    ),
    Layer.provide(
      ConfigProvider.layer(
        ConfigProvider.fromUnknown({
          TELEGRAM_BOT_USERNAME: "tide_test_bot",
          TELEGRAM_BOT_TOKEN: "1000:test-token"
        })
      )
    )
  )

/** The features on recorded models. */
export const TestFeatures = testFeatures(RecordedModel.layer)
