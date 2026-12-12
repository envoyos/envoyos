/**
 * @since 0.0.1
 */
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as Schema from "effect/Schema"
import { Authentication } from "../Auth.ts"
import { Forbidden, InvalidRequest } from "../Errors.ts"
import {
  AgentSettings,
  CaptureRetentionDays,
  ModelSettings,
  NotificationSettings,
  QuietHours,
  Settings,
  SpendSettings,
  TimeZone
} from "../settings/Settings.ts"

/**
 * The user's settings: read with `read`, changed with `write`. A month cap for the models above the server's is
 * `InvalidRequest`.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export class SettingsApi extends HttpApiGroup.make("settings").add(
  HttpApiEndpoint.get("get", "/settings", { success: Settings, error: Forbidden }),
  HttpApiEndpoint.patch("update", "/settings", {
    payload: Schema.Struct({
      timeZone: Schema.optionalKey(TimeZone),
      quietHours: Schema.optionalKey(Schema.NullOr(QuietHours)),
      notifications: Schema.optionalKey(NotificationSettings),
      captureRetentionDays: Schema.optionalKey(CaptureRetentionDays),
      agent: Schema.optionalKey(AgentSettings),
      models: Schema.optionalKey(ModelSettings),
      spend: Schema.optionalKey(SpendSettings)
    }),
    success: Settings,
    // A month cap above the server's (`spend.monthUsd`).
    error: [Forbidden, InvalidRequest]
  })
).middleware(Authentication) {}
