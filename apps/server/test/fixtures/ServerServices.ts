import { AIConfig } from "@envoyos/ai/AIConfig"
import { IntegrationsConfig } from "@envoyos/integrations/IntegrationsConfig"
import { NotificationsConfig } from "@envoyos/notifications/NotificationsConfig"
import { TelegramConfig } from "@envoyos/notifications/telegram/TelegramConfig"
import { RecoveryConfig } from "@envoyos/recovery/RecoveryConfig"
import { SearchConfig } from "@envoyos/search/SearchConfig"
import { TelemetryConfig } from "@envoyos/telemetry/TelemetryConfig"
import { ConfigProvider, Layer } from "effect"

import { settings } from "../../src/config/Settings.ts"
import { InstalledWindows } from "../../src/modules/telemetry/Installed.ts"
import { ProviderSuccesses } from "../../src/modules/workspace/Infrastructure.ts"

/** The core domain config services, read from the ambient `ConfigProvider`. */
export const configs = Layer.mergeAll(
  AIConfig.layer,
  IntegrationsConfig.layer,
  NotificationsConfig.layer,
  RecoveryConfig.layer,
  SearchConfig.layer,
  TelegramConfig.layer,
  TelemetryConfig.layer
)

/** The services that {@link configs} provides. */
export type Configs = Layer.Success<typeof configs>

/** The settings, config services and per-process state that `main.ts` provides, read from the ambient `ConfigProvider`. */
export const serverServices = Layer.mergeAll(settings, InstalledWindows.layer, ProviderSuccesses.layer, configs)

/**
 * A `ConfigProvider` over `values`, and the server services read from it. The layer is fresh, because a memoized one
 * would keep the settings of the first provider it was built with.
 */
export const configured = (values: Record<string, unknown>) =>
  Layer.fresh(serverServices).pipe(Layer.provideMerge(ConfigProvider.layer(ConfigProvider.fromUnknown(values))))
