import { system } from "@envoyos/api/Api"
import { Effect } from "effect"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

// Keep discovery closed until identity can establish the owner.
const deny = () => Effect.fail({ _tag: "Unauthorized" } as const)
/** @stability unstable */
export const ownerRoutes = HttpApiBuilder.group(
  HttpApi.make("envoyos").add(system),
  "system",
  (handlers) => handlers.handleAll({ status: deny, applications: deny, application: deny })
)
