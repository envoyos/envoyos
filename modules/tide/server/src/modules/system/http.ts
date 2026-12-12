import { TideApi } from "@envoyos/tide-domain/Api"
import { ServerVersion } from "@envoyos/tide-domain/api/SystemApi"
import { ContractVersion, TideRelease } from "@envoyos/tide-domain/Contract"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"

/**
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const SystemHandlers = HttpApiBuilder.group(
  TideApi,
  "system",
  Effect.fn(function*(handlers) {
    return handlers.handleAll({
      version: () =>
        Effect.map(
          DateTime.now,
          (serverTime) => new ServerVersion({ version: TideRelease, contract: ContractVersion, serverTime })
        )
    })
  })
)
