/**
 * Event catalogue, history and recovery contracts for the system owner.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Change, ChangeResult, Inventory } from "@envoyos/protocol/Automation"
import { control, deliveryState, replay } from "@envoyos/protocol/Events"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"

import { cursorPage, operationErrors as error, uuid } from "./Contract.ts"
import { OwnerSession } from "./Security.ts"

const params = { id: uuid }
const string = Schema.String
const integer = Schema.Int
const nullable = Schema.NullOr(string)
const reference = Schema.Struct({ id: string })
const event = Schema.Struct({
  id: uuid,
  app: string,
  resource: string,
  resourceId: string,
  revision: integer,
  occurred: integer,
  trace: string,
  correlation: uuid,
  causation: Schema.NullOr(uuid),
  version: integer,
  name: string,
  payload: reference
})
const delivery = Schema.Struct({
  event: uuid,
  subscriber: string,
  state: deliveryState,
  generation: integer,
  failures: integer,
  due: integer,
  error: nullable
})
const attempt = Schema.Struct({
  event: uuid,
  subscriber: string,
  generation: integer,
  started: integer,
  outcome: string,
  error: nullable
})
const decision = Schema.Struct({
  id: uuid,
  event: Schema.NullOr(uuid),
  subscriber: string,
  actor: uuid,
  action: string,
  reason: string,
  at: integer
})
const policy = { id: string, mode: string, capacity: integer, retries: integer }
const contract = Schema.Struct({
  name: string,
  version: integer,
  resource: string,
  description: string,
  payload: reference,
  subscribers: Schema.Array(string)
})
const optional = Schema.optionalKey(Schema.NonEmptyString)

/**
 * Every operation requires the system owner session. POST operations require browser CSRF proof.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const events = HttpApiGroup.make("events").add(
  HttpApiEndpoint.get("rules", "/system/automations", { error, success: Inventory }).annotate(
    OpenApi.Summary,
    "List automation rules"
  ),
  HttpApiEndpoint.post("changeRule", "/system/automations", { error, payload: Change, success: ChangeResult }).annotate(
    OpenApi.Summary,
    "Change an automation rule"
  ),
  HttpApiEndpoint.get("list", "/system/events", {
    query: { app: optional, name: optional, before: Schema.optionalKey(uuid) },
    error,
    success: cursorPage(event)
  }).annotate(OpenApi.Summary, "List events by app or name"),
  HttpApiEndpoint.get("catalogue", "/system/events/catalogue", { error, success: Schema.Array(contract) }).annotate(
    OpenApi.Description,
    "Versioned reference payloads and registered subscriber IDs."
  ).annotate(OpenApi.Summary, "List event contracts"),
  HttpApiEndpoint.get("failures", "/system/events/failures", { error, success: Schema.Array(delivery) }).annotate(
    OpenApi.Summary,
    "List failed event deliveries"
  ),
  HttpApiEndpoint.get("subscribers", "/system/events/subscribers", {
    error,
    success: Schema.Array(Schema.Struct({ ...policy, active: integer, backlog: integer, attention: integer }))
  }).annotate(OpenApi.Summary, "List event subscribers with their backlog"),
  HttpApiEndpoint.post("configure", "/system/events/subscribers/:subscriber", {
    params: { subscriber: string },
    payload: control,
    error,
    success: Schema.Struct(policy)
  }).annotate(OpenApi.Summary, "Configure an event subscriber"),
  HttpApiEndpoint.get("audit", "/system/events/audit", {
    query: { event: Schema.optionalKey(uuid) },
    error,
    success: Schema.Array(decision)
  }).annotate(OpenApi.Summary, "List owner decisions on event deliveries"),
  HttpApiEndpoint.get("inspect", "/system/events/:id", { params, error, success: event }).annotate(
    OpenApi.Summary,
    "Read one event"
  ),
  HttpApiEndpoint.get("deliveries", "/system/events/:id/deliveries", {
    params,
    error,
    success: Schema.Array(delivery)
  }).annotate(OpenApi.Summary, "List an event's deliveries"),
  HttpApiEndpoint.get("attempts", "/system/events/:id/attempts", { params, error, success: Schema.Array(attempt) })
    .annotate(OpenApi.Summary, "List an event's delivery attempts"),
  HttpApiEndpoint.post("replay", "/system/events/:id/replay", {
    params,
    payload: replay,
    error,
    success: Schema.Array(string)
  }).annotate(
    OpenApi.Description,
    "Set preview to true to inspect selected deliveries. Retry skips all completed effects."
  ).annotate(OpenApi.Summary, "Replay an event's deliveries")
).middleware(OwnerSession).annotate(
  OpenApi.Description,
  "Send the __Host-system session cookie, and x-csrf on POST."
)
