/**
 * The generated `shared/Api.ts`, the one contract the server and the browser import, and its schema test.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The generated `shared/Api.ts`, the Notes contract the server and browser share.
 * @internal
 */
export const api = `import { Availability } from "@envoyos/sdk/Capability"
import { Conflict, Forbidden, Missing, Unavailable } from "@envoyos/sdk/Errors"
import { OperationId } from "@envoyos/sdk/Identifiers"
import { Receipt } from "@envoyos/sdk/Notifications"
import { DocumentGrant, DocumentShares, DocumentView } from "@envoyos/sdk/Sharing"
import { Schema } from "effect"
import { HttpApi, HttpApiEndpoint, HttpApiGroup } from "effect/http-api"

import { application } from "../app.ts"

const id = Schema.String.check(Schema.isUUID())

const params = { id }

// The editor checks the same rules, so a person sees these messages before anything is sent.
export const NoteDraft = Schema.Struct({
  title: Schema.String.check(
    Schema.makeFilter((title) => title.trim() !== "" || "Enter a title."),
    Schema.makeFilter((title) => title.length <= 200 || "Use 200 characters or fewer.")
  ),
  content: Schema.String.check(
    Schema.makeFilter((content) => content.length <= 100000 || "Use 100,000 characters or fewer.")
  )
})

// Reusing the operation ID retries the same save. A different draft under the same ID is a conflict.
export const Save = Schema.Struct({ ...NoteDraft.fields, operation: OperationId })

export const Note = Schema.Struct({ id, ...NoteDraft.fields })

export const Page = Schema.Struct({ items: Schema.Array(Note), next: Schema.NullOr(id) })

export const Preferences = Schema.Struct({ compact: Schema.Boolean })

export const Workspace = Schema.Struct({
  ...Preferences.fields,
  name: Schema.String,
  owner: Schema.Boolean,
  writable: Schema.Boolean,
  expires: Schema.NullOr(Schema.Number)
})

export const Review = Schema.Struct({ view: DocumentView, shares: DocumentShares })

export const Publish = Schema.Struct({ revision: DocumentView.fields.revision, options: DocumentGrant })

const Published = Schema.Struct({ id, url: Schema.String })

const error = [Forbidden, Missing, Conflict, Unavailable]

export const Api = HttpApi.make(application.id).add(
  HttpApiGroup.make("notes").add(
    HttpApiEndpoint.get("workspace", "/workspace", { success: Workspace, error }),
    HttpApiEndpoint.get("list", "/notes", { query: { before: Schema.optionalKey(id) }, success: Page, error }),
    HttpApiEndpoint.get("read", "/notes/:id", { params, success: Note, error }),
    HttpApiEndpoint.post("create", "/notes", { payload: Save, success: Note, error }),
    HttpApiEndpoint.put("update", "/notes/:id", { params, payload: Save, success: Note, error }),
    HttpApiEndpoint.delete("remove", "/notes/:id", { params, success: Schema.Struct(params), error }),
    HttpApiEndpoint.put("preferences", "/preferences", { payload: Preferences, success: Preferences, error }),
    HttpApiEndpoint.get("archive", "/archive", { success: Schema.Array(Note), error }),
    HttpApiEndpoint.get("reminders", "/reminders", { success: Availability, error }),
    HttpApiEndpoint.post("remind", "/notes/:id/remind", {
      params,
      payload: Schema.Struct({ operation: OperationId }),
      success: Schema.Union([Receipt, Availability]),
      error
    })
  ).prefix("/api"),
  HttpApiGroup.make("sharing").add(
    HttpApiEndpoint.get("review", "/notes/:id/shares", { params, success: Review, error }),
    HttpApiEndpoint.post("publish", "/notes/:id/shares", { params, payload: Publish, success: Published, error }),
    HttpApiEndpoint.delete("revoke", "/notes/:id/shares/:share", {
      params: { ...params, share: id },
      success: Schema.Struct(params),
      error
    })
  ).prefix("/api")
)
`

/**
 * The generated `test/Api.test.ts`, which checks the shared Notes schemas.
 * @internal
 */
export const apiTest = `import { Schema } from "effect"
import { expect, it } from "vitest"

import { Save } from "../shared/Api.ts"

it("requires a title and a stable operation identifier", () => {
  const note = { title: "First", content: "", operation: crypto.randomUUID() }

  expect(Schema.is(Save)(note)).toBe(true)
  expect(Schema.is(Save)({ ...note, title: " " })).toBe(false)
  expect(Schema.is(Save)({ ...note, operation: "" })).toBe(false)
})
`
