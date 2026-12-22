/**
 * The example's contract: one `notes` group, as an app's `@envoyos/api` module would declare it.
 */
import { Forbidden, Missing, Unavailable } from "@envoyos/sdk/Errors"
import { Schema } from "effect"
import { HttpApi, HttpApiEndpoint, HttpApiGroup } from "effect/http-api"

export const Note = Schema.Struct({
  id: Schema.String,
  title: Schema.NonEmptyString,
  archived: Schema.Boolean,
  updatedAt: Schema.Int
})

const error = [Unavailable, Forbidden, Missing]
const params = { id: Schema.String }

export const notes = HttpApiGroup.make("notes").add(
  HttpApiEndpoint.get("list", "/notes", { success: Schema.Array(Note), error }),
  HttpApiEndpoint.get("export", "/notes/export", { success: Schema.String, error }),
  HttpApiEndpoint.get("read", "/notes/:id", { params, success: Note, error }),
  HttpApiEndpoint.post("create", "/notes", {
    payload: Schema.Struct({ title: Schema.NonEmptyString }),
    success: Note,
    error
  }),
  HttpApiEndpoint.post("archive", "/notes/:id/archive", { params, success: Note, error })
)

export const ExampleApi = HttpApi.make("example").add(notes)
