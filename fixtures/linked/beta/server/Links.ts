/**
 * Linked Beta's links: the owner creates a note in Linked Alpha through `apps.call`, keeps its reference, indexes the
 * link for Alpha's backlinks and reads the chips through Core's reference resolution. Text the owner shares goes
 * through a Home intent, where the owner picks the app that takes it.
 * @stability unstable
 * @since 0.0.1
 */
import * as Apps from "@envoyos/runtime/Apps"
import * as Intents from "@envoyos/runtime/Intents"
import * as References from "@envoyos/runtime/References"
import * as Search from "@envoyos/runtime/Search"
import { client } from "@envoyos/sdk/Contracts"
import { format, parse } from "@envoyos/sdk/Resource"
import { Clock, Effect, Option, Schema } from "effect"
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import { SqlClient } from "effect/sql"
import { randomUUID } from "node:crypto"

import { Hold, Title } from "../../alpha/shared/Notes.ts"
import { Alpha } from "../shared/Alpha.ts"

interface Link {
  readonly id: string
  readonly reference: string
}

interface Received {
  readonly event: string
  readonly note: string
  readonly revision: number
  readonly title: string
}

const body = HttpServerRequest.schemaBodyJson(Schema.Struct({ title: Title, hold: Schema.optionalKey(Hold) }))

const shared = HttpServerRequest.schemaBodyJson(
  Schema.Struct({ text: Schema.NonEmptyString.check(Schema.isMaxLength(65536)) })
)

const projection = (id: string, reference: string, title: string) => ({
  kind: "link",
  id,
  revision: 1,
  title: "Link to " + title,
  text: "",
  path: "/",
  deleted: false,
  links: Option.toArray(parse(reference)).map((target) => ({ relation: "note", target }))
})

/**
 * The owner's routes: list the links with their chips and the events received, create a linked note, and share text
 * through Home.
 * @stability unstable
 * @category routes
 * @since 0.0.1
 */
export const routes = HttpRouter.addAll([
  HttpRouter.route(
    "GET",
    "/api/links",
    Effect.gen(function*() {
      const sql = yield* SqlClient.SqlClient
      const links = yield* sql<Link>`SELECT id::text AS id, reference FROM links ORDER BY created DESC LIMIT 50`
      const received = yield* sql<Received>`
        SELECT event, note, revision, title FROM deliveries ORDER BY received DESC LIMIT 50
      `

      const references = links.flatMap((link) => Option.toArray(parse(link.reference)))
      // A chip that cannot resolve says so. The list itself still loads.
      const chips = references.length
        ? yield* References.resolve(references).pipe(
          Effect.catchCause((cause) => Effect.as(Effect.logWarning("Reference resolution failed", cause), []))
        )
        : []

      return HttpServerResponse.jsonUnsafe({ links, chips, received })
    })
  ),
  HttpRouter.route(
    "POST",
    "/api/links",
    Effect.gen(function*() {
      const input = yield* body
      const id = randomUUID()
      const alpha = client(Alpha, yield* Apps.make)

      // A page waits for the answer, so Core holds the call for 15 seconds at most, then answers that it is running.
      const call = yield* alpha.create_note.v1.call(input, { key: "link:" + id, waitMs: 15000 })
      if (!call.output) return HttpServerResponse.jsonUnsafe({ status: call.status, run: call.run }, { status: 202 })

      const reference = format({ app: Alpha.app, kind: "note", id: call.output.id })
      const sql = yield* SqlClient.SqlClient
      yield* sql`INSERT INTO links (id, reference, created) VALUES (${id}, ${reference}, ${yield* Clock
        .currentTimeMillis})`
      yield* Search.project(projection(id, reference, call.output.title)).pipe(
        Effect.catchCause((cause) => Effect.logWarning("Could not index the link", cause))
      )

      return HttpServerResponse.jsonUnsafe({ id, reference, note: call.output })
    }).pipe(
      Effect.catchTag("SchemaError", () => Effect.succeed(HttpServerResponse.empty({ status: 400 }))),
      Effect.catchTag(
        "ServiceError",
        (error) => Effect.succeed(HttpServerResponse.jsonUnsafe({ reason: error.reason }, { status: 409 }))
      )
    )
  ),
  HttpRouter.route(
    "POST",
    "/api/share",
    Effect.gen(function*() {
      const { text } = yield* shared
      const { url } = yield* Intents.create({ action: "share", subject: { text } })

      return HttpServerResponse.jsonUnsafe({ url })
    }).pipe(Effect.catchTag("SchemaError", () => Effect.succeed(HttpServerResponse.empty({ status: 400 }))))
  )
])

/**
 * Keeps one row per delivered event, so a redelivery changes nothing.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const receive = Effect.fn("Links.receive")(function*(event: Received) {
  const sql = yield* SqlClient.SqlClient
  const now = yield* Clock.currentTimeMillis

  yield* sql`
    INSERT INTO deliveries (event, note, revision, title, received)
    VALUES (${event.event}, ${event.note}, ${event.revision}, ${event.title}, ${now})
    ON CONFLICT (event) DO NOTHING
  `
})
