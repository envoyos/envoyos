/**
 * Google Workspace editing. Each update addresses the approved document, deck or workbook.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

import { empty, identifier, title } from "../Contract.ts"
import { google } from "./Adapter.ts"

const products = [
  ["docs", "documents", "document", "v1"],
  ["sheets", "spreadsheets", "spreadsheet", "v4"],
  ["slides", "presentations", "presentation", "v1"]
] as const

const doc = ["documents", "drive.file", "drive"]

const sheet = ["spreadsheets", "drive.file", "drive"]

const deck = ["presentations", "drive.file", "drive"]

const data = Schema.NonEmptyString.check(Schema.isMaxLength(65536))

const findReplace = Schema.Struct({ find: title, replace: Schema.String, matchCase: Schema.Boolean })

const range = Schema.NonEmptyString.check(
  Schema.isMaxLength(512),
  Schema.isPattern(/^[^/\\%?#\p{Cc}]+$/u),
  Schema.makeFilter((name) => name !== "." && name !== "..")
)

const cells = Schema.Array(Schema.Array(Schema.Union([Schema.String, Schema.Number, Schema.Boolean, Schema.Null])))

const values = Schema.Struct({
  range,
  values: cells,
  format: Schema.optionalKey(Schema.Literals(["RAW", "USER_ENTERED"]))
})

const rangePath = (id: string, area: string) => "/v4/spreadsheets/" + id + "/values/" + encodeURIComponent(area)

function replaceText(input: typeof findReplace.Type) {
  const containsText = { text: input.find, matchCase: input.matchCase }

  return { requests: [{ replaceAllText: { containsText, replaceText: input.replace } }] }
}

const documents = products.flatMap(([service, resource, target, version]) => {
  const path = "/" + version + "/" + resource
  const write = [resource, "drive.file", "drive"]
  const read = [resource + ".readonly", ...write, "drive.readonly"]

  return [
    google(
      service,
      service + ".create",
      "Create a blank " + target + ".",
      "account",
      write,
      "write",
      Schema.Struct({ title }),
      (_, input) => ({ method: "POST", path, body: service === "sheets" ? { properties: input } : input })
    ),

    google(service, service + ".get", "Read the selected " + target + ".", target, read, "read", empty, (id) => ({
      path: path + "/" + id
    })),

    google(
      service,
      service + ".batchUpdate",
      "Apply a reviewed batch of Google " + service + " edit requests. The batch may delete content.",
      target,
      write,
      "delete",
      Schema.Struct({
        requests: Schema.Array(Schema.JsonObject).check(Schema.isMinLength(1), Schema.isMaxLength(100))
      }),
      (id, body) => ({ method: "POST", path: path + "/" + id + ":batchUpdate", body })
    )
  ]
})

/**
 * Typed operations for common edits plus separately granted native edit batches.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const office = [
  ...documents,
  google(
    "docs",
    "docs.append",
    "Append text to a document.",
    "document",
    doc,
    "write",
    Schema.Struct({ text: data }),
    (id, { text }) => ({
      method: "POST",
      path: "/v1/documents/" + id + ":batchUpdate",
      body: { requests: [{ insertText: { endOfSegmentLocation: {}, text } }] }
    })
  ),

  google(
    "docs",
    "docs.replace",
    "Replace text across the document.",
    "document",
    doc,
    "write",
    findReplace,
    (id, input) => ({
      method: "POST",
      path: "/v1/documents/" + id + ":batchUpdate",
      body: replaceText(input)
    })
  ),

  google(
    "slides",
    "slides.replace",
    "Replace text across the presentation.",
    "presentation",
    deck,
    "write",
    findReplace,
    (id, input) => ({
      method: "POST",
      path: "/v1/presentations/" + id + ":batchUpdate",
      body: replaceText(input)
    })
  ),

  google(
    "slides",
    "slides.pages.get",
    "Read one slide by page ID.",
    "presentation",
    ["presentations.readonly", "drive.readonly", ...deck],
    "read",
    Schema.Struct({ id: identifier }),
    (id, input) => ({ path: "/v1/presentations/" + id + "/pages/" + input.id })
  ),

  google(
    "slides",
    "slides.pages.create",
    "Append a slide using a predefined layout.",
    "presentation",
    deck,
    "write",
    Schema.Struct({ layout: Schema.Literals(["TITLE", "TITLE_AND_BODY", "TITLE_ONLY", "BLANK", "SECTION_HEADER"]) }),
    (id, { layout }) => ({
      method: "POST",
      path: "/v1/presentations/" + id + ":batchUpdate",
      body: { requests: [{ createSlide: { slideLayoutReference: { predefinedLayout: layout } } }] }
    })
  ),

  google(
    "sheets",
    "sheets.tabs.create",
    "Add a named worksheet.",
    "spreadsheet",
    sheet,
    "write",
    Schema.Struct({ title }),
    (id, properties) => ({
      method: "POST",
      path: "/v4/spreadsheets/" + id + ":batchUpdate",
      body: { requests: [{ addSheet: { properties } }] }
    })
  ),

  google(
    "sheets",
    "sheets.values.get",
    "Read an A1 range of cells.",
    "spreadsheet",
    ["spreadsheets.readonly", "drive.readonly", ...sheet],
    "read",
    Schema.Struct({ range }),
    (id, input) => ({ path: rangePath(id, input.range) }),
    Schema.Struct({ range: Schema.String, values: Schema.optionalKey(cells) })
  ),

  google(
    "sheets",
    "sheets.values.update",
    "Set cell values using raw values by default.",
    "spreadsheet",
    sheet,
    "write",
    values,
    (id, input) => ({
      method: "PUT",
      path: rangePath(id, input.range),
      query: { valueInputOption: input.format ?? "RAW" },
      body: { values: input.values }
    })
  ),

  google(
    "sheets",
    "sheets.values.append",
    "Append rows below the selected table.",
    "spreadsheet",
    sheet,
    "write",
    values,
    (id, input) => ({
      method: "POST",
      path: rangePath(id, input.range) + ":append",
      query: { valueInputOption: input.format ?? "RAW" },
      body: { values: input.values }
    })
  ),

  google(
    "sheets",
    "sheets.values.clear",
    "Clear the selected cell range.",
    "spreadsheet",
    sheet,
    "delete",
    Schema.Struct({ range }),
    (id, input) => ({ method: "POST", path: rangePath(id, input.range) + ":clear", body: {} })
  )
]
