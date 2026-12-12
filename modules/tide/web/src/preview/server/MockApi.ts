// The mock API: `TideApi` served in the browser from the preview world, as a fetch handler.
import { TideApi } from "@envoyos/tide-domain/Api"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServer from "effect/http/HttpServer"
import * as Layer from "effect/Layer"
import type { PreviewStore } from "../store.ts"
import { ActivityGroupLive } from "./activity.ts"
import { AiGroupLive } from "./ai.ts"
import { AskGroupLive } from "./ask.ts"
import { BriefGroupLive } from "./brief.ts"
import { EventsHandlers, MiddlewareLive, SessionHandlers, SystemHandlers } from "./core.ts"
import { ExperimentsGroupLive } from "./experiments.ts"
import { FeedsHandlers } from "./feeds.ts"
import { LibraryGroupsLive } from "./library.ts"
import { MemoryGroupLive } from "./memory.ts"
import { PeopleGroupLive } from "./people.ts"
import { PlanGroupLive } from "./plan.ts"
import { Preview } from "./Preview.ts"
import { ResultsHandlers } from "./results.ts"
import { SecurityGroupsLive } from "./security.ts"
import { SetupGroupsLive } from "./setup.ts"
import { SuggestionsGroupLive } from "./suggestions.ts"
import { WindowsGroupLive } from "./windows.ts"

export const mockApi = (store: PreviewStore) => {
  const groups = Layer.mergeAll(
    SystemHandlers,
    SessionHandlers,
    EventsHandlers,
    SetupGroupsLive,
    SecurityGroupsLive,
    SuggestionsGroupLive,
    MemoryGroupLive,
    PlanGroupLive,
    BriefGroupLive,
    LibraryGroupsLive,
    PeopleGroupLive,
    FeedsHandlers,
    ResultsHandlers,
    ActivityGroupLive,
    AiGroupLive,
    AskGroupLive,
    WindowsGroupLive,
    ExperimentsGroupLive
  )
  const app = HttpApiBuilder.layer(TideApi).pipe(
    Layer.provide(groups),
    Layer.provide(MiddlewareLive),
    Layer.provide(Layer.succeed(Preview, store)),
    Layer.provide(HttpServer.layerServices)
  )
  return HttpRouter.toWebHandler(app, { disableLogger: true })
}
