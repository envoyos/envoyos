import { TideApi } from "@envoyos/tide-domain/Api"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { requireScope } from "../auth/Authentication.ts"
import { AuditLog } from "./AuditLog.ts"

/**
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const SecurityHandlers = HttpApiBuilder.group(
  TideApi,
  "security",
  Effect.fn(function*(handlers) {
    const audit = yield* AuditLog

    return handlers.handleAll({
      events: Effect.fn(function*({ query }) {
        const user = yield* requireScope("read")
        const page = yield* audit.list(user.id, { size: query.pageSize ?? 50, after: query.pageToken })
        return { items: page.items, nextPageToken: page.next }
      })
    })
  })
)
