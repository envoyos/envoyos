/**
 * Installed callers can inspect their own slots and execute a single pinned invocation.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { listActive } from "@envoyos/applications/Registry"
import type { Call } from "@envoyos/identity/Contract"
import { IntegrationError, type Principal, reject } from "@envoyos/integrations/Authority"
import { list } from "@envoyos/integrations/Bindings"
import { invoke, preview, resume } from "@envoyos/integrations/Executions"
import { requestSetup } from "@envoyos/integrations/Setup"
import { invocation } from "@envoyos/protocol/Integrations"
import { BindingId } from "@envoyos/sdk/Identifiers"
import { Effect, Schema } from "effect"

/**
 * Combine static application IDs and active installation UUIDs for owner administration.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const availableApps = Effect.fnUntraced(function*(call: Call, apps: ReadonlyArray<string>) {
  const installed = yield* listActive(call)

  return [...apps, ...installed.filter((app) => app.credential).map((app) => app.id)]
})

/**
 * The issuer supplies the verified owner and installation. The app cannot select an account or edit a target.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const connections = Effect.fn("Installed.connections")(
  function*(
    principal: Principal,
    app: string,
    operation: string,
    resource: string,
    payload: unknown
  ) {
    if (!principal.apps.includes(app)) return yield* reject("Denied")
    if (operation === "connections.list" && resource === "bindings") {
      if (
        Schema.is(Schema.Union([Schema.Struct({ setup: Schema.String }), Schema.Struct({ status: Schema.String })]))(
          payload
        )
      ) return yield* requestSetup(principal, app, payload)
      const rows = yield* list(principal, app)

      return rows.map(({ id, slot, revision, provider, target, operations }) => ({
        id,
        slot,
        revision,
        provider,
        target,
        operations
      }))
    }

    if (operation !== "connections.execute") return yield* reject("Denied")

    if (Schema.is(Schema.Struct({ resume: Schema.String.check(Schema.isUUID()) }))(payload)) {
      if (!Schema.is(BindingId)(resource)) return yield* reject("Missing")
      const { receipt: { id, state, reason }, data, next } = yield* resume(
        principal,
        app,
        resource,
        payload.resume,
        "app"
      )
      return { receipt: { id, state, reason }, data, next }
    }
    if (Schema.is(Schema.Struct({ preview: invocation }))(payload)) {
      if (payload.preview.binding !== resource) return yield* reject("Denied")
      return yield* preview(principal, app, payload.preview)
    }

    const request = yield* Schema.decodeUnknownEffect(invocation, { onExcessProperty: "error" })(payload)
      .pipe(Effect.mapError(() => reject("Invalid")))

    if (request.binding !== resource) return yield* reject("Denied")

    const { receipt: { id, state, reason }, data, next } = yield* invoke(principal, app, request)
    return { receipt: { id, state, reason }, data, next }
  },
  Effect.mapError((error) => {
    if (error instanceof IntegrationError) return error
    if (error._tag === "ProviderError" && error.reason === "Invalid") return reject("Invalid")
    return reject("Unavailable")
  })
)
