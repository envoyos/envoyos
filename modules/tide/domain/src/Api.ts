/**
 * Tide product routes on the shared workspace API host under `/tide`.
 *
 * @since 0.0.1
 */
import * as HttpApi from "effect/http-api/HttpApi"
import * as OpenApi from "effect/http-api/OpenApi"
import { AccountsApi } from "./api/AccountsApi.ts"
import { ActivityApi } from "./api/ActivityApi.ts"
import { AskApi } from "./api/AskApi.ts"
import { SessionApi } from "./api/AuthApi.ts"
import { BriefApi } from "./api/BriefApi.ts"
import { CapturesApi } from "./api/CapturesApi.ts"
import { CyclesApi } from "./api/CyclesApi.ts"
import { DevicesApi, PairingApi } from "./api/DevicesApi.ts"
import { EventsApi } from "./api/EventsApi.ts"
import { ExperimentsApi } from "./api/ExperimentsApi.ts"
import { FeedsApi } from "./api/FeedsApi.ts"
import { IngestApi } from "./api/IngestApi.ts"
import { LibraryApi } from "./api/LibraryApi.ts"
import { McpApi } from "./api/McpApi.ts"
import { MeApi } from "./api/MeApi.ts"
import { MediaApi } from "./api/MediaApi.ts"
import { MemoryApi } from "./api/MemoryApi.ts"
import { MentionsApi } from "./api/MentionsApi.ts"
import { ModelsApi } from "./api/ModelsApi.ts"
import { OverlayApi } from "./api/OverlayApi.ts"
import { PeopleApi } from "./api/PeopleApi.ts"
import { PlanApi } from "./api/PlanApi.ts"
import { ResultsApi } from "./api/ResultsApi.ts"
import { SecurityApi } from "./api/SecurityApi.ts"
import { SettingsApi } from "./api/SettingsApi.ts"
import { SuggestionsApi } from "./api/SuggestionsApi.ts"
import { SystemApi } from "./api/SystemApi.ts"
import { TelegramApi } from "./api/TelegramApi.ts"
import { WindowsApi } from "./api/WindowsApi.ts"
import { ContractCheck, DefectReporting, MalformedIds, TideRelease } from "./Contract.ts"

/**
 * The contract shared by the server (handlers), the web app and the extension (typed clients). Groups are added by
 * the feature that needs them; the middleware applies to every group added before it.
 *
 * @stability unstable
 * @category api
 * @since 0.0.1
 */
export class TideApi extends HttpApi.make("tide")
  .add(SystemApi)
  .add(SessionApi)
  .add(DevicesApi)
  .add(PairingApi)
  .add(SecurityApi)
  .add(MeApi)
  .add(AccountsApi)
  .add(SettingsApi)
  .add(IngestApi)
  .add(CapturesApi)
  .add(MediaApi)
  .add(ActivityApi)
  .add(LibraryApi)
  .add(PeopleApi)
  .add(MentionsApi)
  .add(ResultsApi)
  .add(FeedsApi)
  .add(SuggestionsApi)
  .add(MemoryApi)
  .add(BriefApi)
  .add(PlanApi)
  .add(McpApi)
  .add(CyclesApi)
  .add(TelegramApi)
  .add(EventsApi)
  .add(ModelsApi)
  .add(AskApi)
  .add(WindowsApi)
  .add(ExperimentsApi)
  .add(OverlayApi)
  .middleware(DefectReporting)
  .middleware(MalformedIds)
  .middleware(ContractCheck)
  .prefix("/tide")
  .annotateMerge(OpenApi.annotations({ title: "tide API", version: TideRelease }))
{}
