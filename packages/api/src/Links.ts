/**
 * Owner backlinks: which records in installed apps link to a record.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { BacklinkCursor, BacklinkPage } from "@envoyos/sdk/Search"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"

import { operationErrors } from "./Contract.ts"
import { OwnerSession } from "./Security.ts"

/**
 * Backlinks for Home. `ref` is a reference in its `envoyos://<app>/<kind>/<id>` text form. A source app that is
 * inactive, unhealthy or blocked from search contributes nothing.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export const links = HttpApiGroup.make("links").add(
  HttpApiEndpoint.get("backlinks", "/system/links", {
    query: {
      ref: Schema.String.check(Schema.isMaxLength(1024)),
      cursor: Schema.optionalKey(BacklinkCursor),
      limit: Schema.optionalKey(
        Schema.NumberFromString.check(Schema.isInt(), Schema.isBetween({ minimum: 1, maximum: 100 }))
      )
    },
    error: operationErrors,
    success: BacklinkPage
  }).annotate(OpenApi.Summary, "List the records that link to a record, 50 per page unless a limit is given")
).middleware(OwnerSession)
