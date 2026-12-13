import { NodeServices } from "@effect/platform-node"
import { inject } from "@effect/vitest"
import { Database as PlatformDatabase } from "@envoyos/database/Database"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { ConfigProvider, Layer } from "effect"
import { Database } from "../../src/platform/db/Database.ts"
import { ObjectStorage } from "../../src/platform/storage/ObjectStorage.ts"

const settings = ConfigProvider.layer(ConfigProvider.fromUnknown(inject("tideConnection")))
const host = Layer.merge(PlatformDatabase.layer, StorageProvider.layer).pipe(
  Layer.provide([settings, NodeServices.layer])
)

export const TestDatabase = Database.layer.pipe(Layer.provideMerge(host))
export const TestObjectStorage = ObjectStorage.layer.pipe(Layer.provide(host))

export const keyOfSignedUrl = (url: string) =>
  decodeURIComponent(new URL(url).pathname).replace("/workspace/primary/products/tide/", "")
