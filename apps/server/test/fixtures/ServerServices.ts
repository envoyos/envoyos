import { ConfigProvider, Layer } from "effect"

import { settings } from "../../src/config/Settings.ts"
import { InstalledWindows } from "../../src/modules/telemetry/Installed.ts"
import { ProviderSuccesses } from "../../src/modules/workspace/Infrastructure.ts"

/** The settings and per-process state that `main.ts` provides, read from the ambient `ConfigProvider`. */
export const serverServices = Layer.mergeAll(settings, InstalledWindows.layer, ProviderSuccesses.layer)

/**
 * A `ConfigProvider` over `values`, and the server services read from it. The layer is fresh, because a memoized one
 * would keep the settings of the first provider it was built with.
 */
export const configured = (values: Record<string, unknown>) =>
  Layer.fresh(serverServices).pipe(Layer.provideMerge(ConfigProvider.layer(ConfigProvider.fromUnknown(values))))
