/**
 * Every settings service of a server process, for the runtime boundary.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Layer } from "effect"

import { HostDirectories } from "./HostDirectories.ts"
import { HttpSettings } from "./HttpSettings.ts"
import { InfrastructureSettings } from "./InfrastructureSettings.ts"
import { IntelligenceSettings } from "./IntelligenceSettings.ts"
import { LiveSettings } from "./LiveSettings.ts"
import { ProcessingSettings } from "./ProcessingSettings.ts"
import { PushSettings } from "./PushSettings.ts"
import { RateLimitSettings } from "./RateLimitSettings.ts"

/**
 * Reads each setting once from the ambient `ConfigProvider` when the layer is built.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const settings = Layer.mergeAll(
  HostDirectories.layer,
  HttpSettings.layer,
  InfrastructureSettings.layer,
  IntelligenceSettings.layer,
  LiveSettings.layer,
  ProcessingSettings.layer,
  PushSettings.layer,
  RateLimitSettings.layer
)
