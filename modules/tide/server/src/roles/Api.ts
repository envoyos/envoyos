import { TideApi } from "@envoyos/tide-domain/Api"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import * as Layer from "effect/Layer"
import { AccountsHandlers } from "../modules/accounts/http.ts"
import { ActivityHandlers } from "../modules/activity/http.ts"
import { AiHandlers } from "../modules/ai/http.ts"
import { AskHandlers } from "../modules/ask/http.ts"
import { SecurityHandlers } from "../modules/audit/http.ts"
import { AuthenticationLive } from "../modules/auth/Authentication.ts"
import { SessionHandlers } from "../modules/auth/http.ts"
import { BriefHandlers } from "../modules/brief/http.ts"
import { CapturesHandlers, IngestHandlers } from "../modules/capture/http.ts"
import { CyclesHandlers } from "../modules/cycles/http.ts"
import { DevicesHandlers, PairingHandlers } from "../modules/devices/http.ts"
import { EventsHandlers } from "../modules/events/http.ts"
import { ExperimentsHandlers } from "../modules/experiments/http.ts"
import { FeedsHandlers } from "../modules/feeds/http.ts"
import { LibraryHandlers } from "../modules/library/http.ts"
import { McpHandlers } from "../modules/mcp/http.ts"
import { MediaHandlers } from "../modules/media/http.ts"
import { MemoryHandlers } from "../modules/memory/http.ts"
import { MentionsHandlers } from "../modules/mentions/http.ts"
import { OverlayHandlers } from "../modules/overlay/http.ts"
import { PeopleHandlers } from "../modules/people/http.ts"
import { PlanHandlers } from "../modules/plan/http.ts"
import { ResultsHandlers } from "../modules/results/http.ts"
import { SettingsHandlers } from "../modules/settings/http.ts"
import { SuggestionsHandlers } from "../modules/suggestions/http.ts"
import { SystemHandlers } from "../modules/system/http.ts"
import { TelegramHandlers } from "../modules/telegram/http.ts"
import { MeHandlers } from "../modules/users/http.ts"
import { WindowsHandlers } from "../modules/windows/http.ts"
import { BodyLimitMiddleware } from "../platform/http/BodyLimit.ts"
import { ContractCheckLive, MalformedIdsLive } from "../platform/http/Contract.ts"
import { IdempotencyMiddleware } from "../platform/http/Idempotency.ts"
import { RateLimitMiddleware } from "../platform/ratelimit/RateLimits.ts"

/** Every group's handlers with the contract middleware; tests serve these in memory. */
const ApiHandlers = Layer.mergeAll(
  SystemHandlers,
  SessionHandlers,
  DevicesHandlers,
  PairingHandlers,
  SecurityHandlers,
  MeHandlers,
  AccountsHandlers,
  SettingsHandlers,
  IngestHandlers,
  CapturesHandlers,
  MediaHandlers,
  ActivityHandlers,
  LibraryHandlers,
  PeopleHandlers,
  MentionsHandlers,
  ResultsHandlers,
  FeedsHandlers,
  SuggestionsHandlers,
  MemoryHandlers,
  BriefHandlers,
  PlanHandlers,
  McpHandlers,
  CyclesHandlers,
  TelegramHandlers,
  EventsHandlers,
  AiHandlers,
  AskHandlers,
  WindowsHandlers,
  ExperimentsHandlers,
  OverlayHandlers
).pipe(
  Layer.provideMerge(Layer.mergeAll(ContractCheckLive, MalformedIdsLive, AuthenticationLive))
)

/**
 * Tide middleware is scoped to this route layer. The host owns ingress, tracing and health.
 *
 * @stability experimental
 * @category operations
 * @since 0.0.1
 */
export const ApiRoutes = HttpApiBuilder.layer(TideApi).pipe(
  Layer.provide(ApiHandlers),
  Layer.provide(IdempotencyMiddleware),
  Layer.provide(RateLimitMiddleware),
  Layer.provide(BodyLimitMiddleware)
)
