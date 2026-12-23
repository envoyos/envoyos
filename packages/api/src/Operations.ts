/**
 * The operations installed apps provide to Home that the owner can run from the command palette. It stays apart from
 * the dashboard group, so the desktop's landing never loads these schemas.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { applicationId, operationName, RunId } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"

import { operationErrors, Uuid } from "./Contract.ts"
import { HomeOrigin, OwnerSession } from "./Security.ts"

const text = Schema.String.check(Schema.isMaxLength(512))

/**
 * The one text field an operation asks for, read from its job's input schema. `label` is the field's `title`, or its
 * name when the schema has none.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const OperationField = Schema.Struct({
  name: Schema.String.check(Schema.isMaxLength(128)),
  label: text,
  required: Schema.Boolean,
  maxLength: Schema.optionalKey(Schema.Int.check(Schema.isGreaterThan(0)))
})

/**
 * An operation the palette can run: the newest version an active app provides to Home whose input is empty or one
 * text field. `field` is absent when the operation takes no input.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const HomeOperation = Schema.Struct({
  app: applicationId,
  appName: text,
  name: operationName,
  version: Schema.Int,
  title: text,
  description: text,
  risk: Schema.Literals(["read", "write"]),
  field: Schema.optionalKey(OperationField)
})

/**
 * A decoded `HomeOperation`.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type HomeOperation = typeof HomeOperation.Type

/**
 * One run of an operation for the owner. `key` makes a retry return the same run. `input` is `{}` or holds the one
 * text field.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const OperationRequest = Schema.Struct({
  app: applicationId,
  name: operationName,
  version: Schema.Int,
  key: Uuid,
  input: Schema.Record(Schema.String, Schema.String.check(Schema.isMaxLength(65536)))
})

/**
 * Where a run stands when Core answers, with the states an app call reports. Core waits up to ten seconds before it
 * answers `running`. The literals repeat `AppCallStatus` from `@envoyos/sdk/Operations`, whose job schema compiler a
 * browser that only runs operations never needs.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const OperationRun = Schema.Struct({
  run: RunId,
  status: Schema.Literals(["running", "waiting_approval", "succeeded", "failed", "cancelled"])
})

/**
 * A decoded `OperationRun`.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type OperationRun = typeof OperationRun.Type

/**
 * The owner's operations from Home. Each run carries a `HomeProof`, so a worker receives it only while the app still
 * provides the operation to Home.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export const operations = HttpApiGroup.make("operations").add(
  HttpApiEndpoint.get("list", "/system/operations", {
    error: operationErrors,
    success: Schema.Array(HomeOperation)
  }).annotate(HomeOrigin, true).annotate(OpenApi.Summary, "List the operations Home can run"),
  HttpApiEndpoint.post("run", "/system/operations/run", {
    payload: OperationRequest,
    error: operationErrors,
    success: OperationRun
  }).annotate(HomeOrigin, true).annotate(OpenApi.Summary, "Run an operation an app provides to Home")
).middleware(OwnerSession)
