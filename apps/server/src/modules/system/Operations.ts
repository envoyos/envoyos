/**
 * The operations installed apps provide to Home, for the owner's command palette. Only an operation whose job takes
 * no input or one text field is offered, because the palette asks for at most one line. Each run carries a
 * `HomeProof`, so a worker receives it only while the release still provides the operation to Home.
 * @stability unstable
 * @since 0.0.1
 */
import { type HomeOperation, type OperationRequest, operations } from "@envoyos/api/Operations"
import { active, listActive, visible } from "@envoyos/applications/Registry"
import { installations } from "@envoyos/applications/Schema"
import { CurrentTransaction } from "@envoyos/database/Database"
import { CurrentActor } from "@envoyos/identity/Contract"
import { Forbidden, Missing } from "@envoyos/sdk/Errors"
import { current } from "@envoyos/sdk/Operations"
import * as Await from "@envoyos/workflows/Await"
import { HomeProof, inspectIn, submitIn } from "@envoyos/workflows/Installed"
import { invalid } from "@envoyos/workflows/Jobs"
import type { Run } from "@envoyos/workflows/Schema"
import { eq } from "drizzle-orm"
import { Effect } from "effect"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import * as Failure from "../../platform/http/Failure.ts"
import { transact } from "../../platform/http/Request.ts"
import { callStatus } from "../applications/Calls.ts"
import * as WorkflowsFailure from "../workflows/Failure.ts"

// Long enough for a connected worker to finish a quick operation, and short of the owner's patience.
const longest = 10000

type Field = NonNullable<HomeOperation["field"]>

const isObject = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

/**
 * What the palette asks for to run a job with `input` as its schema: `null` for an object without properties, the
 * one string property, or `undefined` when one line cannot fill the input.
 * @internal
 */
export const prompt = (input: Readonly<Record<string, unknown>>): Field | null | undefined => {
  const properties = input.properties ?? {}
  const required = input.required ?? []
  if (input.type !== "object" || !isObject(properties) || !Array.isArray(required)) return undefined

  const [name, ...others] = Object.keys(properties)
  if (name === undefined) return required.length === 0 ? null : undefined

  const field = properties[name]
  if (others.length > 0 || !isObject(field) || field.type !== "string") return undefined
  if (required.some((entry) => entry !== name)) return undefined

  return {
    name,
    label: typeof field.title === "string" && field.title.trim() !== "" ? field.title : name,
    required: required.length > 0,
    ...typeof field.maxLength === "number" ? { maxLength: field.maxLength } : {}
  }
}

/**
 * Lists the newest version of each operation an active app provides to Home that the palette can run.
 * @internal
 */
export const homeOperations = Effect.fn("Home.operations")(function*() {
  const actor = yield* CurrentActor
  if (actor?.kind !== "owner") return yield* new Forbidden()

  const rows = yield* listActive()

  return rows.flatMap((row) => {
    const { provides, jobs } = row.release.manifest
    const names = new Set((provides ?? []).map((item) => item.name))

    return [...names].flatMap((name): Array<HomeOperation> => {
      const operation = current(provides, name, "home")
      const job = operation && jobs?.find((entry) => entry.name === operation.job)
      const field = job ? prompt(job.input) : undefined
      if (!operation || field === undefined) return []

      return [{
        app: row.slug,
        appName: visible(row).name,
        name: operation.name,
        version: operation.version,
        title: operation.title,
        description: operation.description,
        risk: operation.risk,
        ...field ? { field } : {}
      }]
    })
  })
})

/**
 * Submits the operation `request` names for the owner, once per key, in the request's transaction. Fails with
 * `Forbidden` for anyone but the owner, `Missing` when no active app provides the operation to Home, and `Invalid` for
 * another version or an input the palette could not have sent.
 * @internal
 */
export const submitOperation = Effect.fn("Home.submitOperation")(function*(request: typeof OperationRequest.Type) {
  const tx = yield* CurrentTransaction
  const actor = yield* CurrentActor
  if (actor?.kind !== "owner") return yield* new Forbidden()

  const [found] = yield* tx.select({ id: installations.id }).from(installations)
    .where(eq(installations.slug, request.app))
  if (!found) return yield* new Missing()

  const row = yield* active(found.id)
  const { jobs, provides } = row.release.manifest
  const operation = current(provides, request.name, "home")
  const job = operation && jobs?.find((entry) => entry.name === operation.job)
  if (!job) return yield* new Missing()
  if (operation.version !== request.version) return yield* invalid

  const field = prompt(job.input)
  const keys = Object.keys(request.input)
  if (field === undefined || keys.some((key) => key !== field?.name) || (field?.required && keys.length === 0)) {
    return yield* invalid
  }

  return yield* submitIn(
    tx,
    row.id,
    actor.id,
    { job: job.name, version: job.version, key: "home:" + request.key, input: request.input },
    undefined,
    HomeProof.make({ operation: operation.name, version: operation.version })
  )
})

/**
 * Where the owner's run stands now, in the request's transaction.
 * @internal
 */
export const operationOutcome = Effect.fn("Home.operationOutcome")(function*(submitted: Run) {
  const tx = yield* CurrentTransaction
  const row = yield* inspectIn(tx, submitted.app, submitted.principal, submitted.id)

  return { run: row.id, status: callStatus(row) }
})

const failure = Failure.declare(WorkflowsFailure.job)

/**
 * The owner's operation routes. A run waits outside any transaction for up to ten seconds, then answers where it
 * stands, so a slow run answers `running` and keeps going.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const operationRoutes = (apps: ReadonlyArray<string>) => {
  const layer = HttpApiBuilder.group(
    HttpApi.make("workspace").add(operations),
    "operations",
    (handlers) =>
      handlers.handleAll({
        list: () => transact(apps, homeOperations()).pipe(failure),
        run: Effect.fnUntraced(
          function*({ payload }) {
            const submitted = yield* transact(apps, submitOperation(payload))
            const listener = yield* Await.listen(submitted.app)

            yield* Effect.timeoutOption(Await.settled(listener, submitted.principal, submitted.id), longest)

            return yield* transact(apps, operationOutcome(submitted))
          },
          Effect.scoped,
          failure
        )
      })
  )

  return { group: operations, layer }
}
