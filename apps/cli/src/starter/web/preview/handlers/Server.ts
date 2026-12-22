/**
 * The generated `web/src/preview/handlers/server.ts`: the app's own `HttpApi`, served from the preview's world.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The generated `preview/handlers/server.ts`.
 * @internal
 */
export const server = `import type * as Testing from "@envoyos/preview/Testing"
import { Layer } from "effect"
import type { HttpApi } from "effect/http-api"
import { HttpApiBuilder } from "effect/http-api"

import { Api } from "../../../../shared/Api.ts"
import type { World } from "../world/world.ts"
import { notesFixtures, notesGroup } from "./notes.ts"
import { sharingGroup } from "./sharing.ts"

type Groups = typeof Api extends HttpApi.HttpApi<string, infer Group> ? Group : never

export const fixtures = { notes: notesFixtures } satisfies Testing.Fixtures<Groups, World>

export const server = HttpApiBuilder.layer(Api).pipe(Layer.provide([notesGroup, sharingGroup]))
`
