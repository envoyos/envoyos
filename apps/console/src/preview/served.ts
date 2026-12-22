/**
 * The decoded success value of any Console endpoint, for slices and fixtures whose record type the API does not
 * export by name.
 * @stability unstable
 * @since 0.0.1
 */
import type { EnvoyosApi } from "@envoyos/client/Atoms"
import type { HttpApi, HttpApiEndpoint, HttpApiGroup } from "effect/http-api"

/**
 * Every group of the Console API.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Groups = typeof EnvoyosApi extends HttpApi.HttpApi<string, infer G> ? G : never

/**
 * What `group.endpoint` answers, decoded. `Served<"notifications", "list">["items"][number]` is one notification.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Served<
  Group extends HttpApiGroup.Identifier<Groups>,
  Endpoint extends HttpApiEndpoint.Identifier<HttpApiGroup.Endpoints<HttpApiGroup.WithIdentifier<Groups, Group>>>
> = HttpApiEndpoint.SuccessWithIdentifier<
  HttpApiGroup.Endpoints<HttpApiGroup.WithIdentifier<Groups, Group>>,
  Endpoint
>
