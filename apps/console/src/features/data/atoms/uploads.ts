/**
 * Upload reservations and processing jobs, newest first.
 * @stability unstable
 * @since 0.0.1
 */
import { UploadActivity } from "@envoyos/api/Dashboard"
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Effect, Schema } from "effect"
import { Atom } from "effect/reactivity"

import { previewQuery, previewView } from "../../../atoms/preview.ts"

const decodeActivity = Schema.decodeUnknownEffect(Schema.Array(UploadActivity))

/**
 * One page of transfers and processing jobs after the `before` cursor (`""` for the first page). `next` is `null` on
 * the last page. Preview reads its activity as one page.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const uploadsAtom = Atom.family((before: string) =>
  previewQuery(
    EnvoyosApiClient.query("dashboard", "uploads", {
      query: before ? { before } : {},
      reactivityKeys: queryKeys.uploads.list,
      timeToLive: "1 minute"
    }),
    (preview, get) =>
      preview.list(previewView("uploads"), get).pipe(
        Effect.flatMap(decodeActivity),
        Effect.map((items) => ({ items, next: null }))
      )
  )
)
