/**
 * Drive metadata, file lifecycle, sharing and comments. Content-changing operations require file bindings.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

import { empty, identifier, limit, title } from "../Contract.ts"
import { google } from "./Adapter.ts"

const fileWrite = ["drive.file", "drive"]

const fileRead = ["drive.readonly", ...fileWrite]

const metadata = ["drive.metadata.readonly", ...fileRead]

const files = "/drive/v3/files"

const fileFields =
  "id,name,mimeType,parents,size,description,modifiedTime,createdTime,webViewLink,starred,trashed,version"

const commentFields = "id,content,createdTime,modifiedTime,author(displayName),resolved"

const comment = Schema.Struct({ id: identifier })

/**
 * Account discovery is separate from file-bound edits.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const drive = [
  google(
    "www",
    "drive.about",
    "Inspect Drive storage usage and user details.",
    "account",
    metadata,
    "read",
    empty,
    () => ({ path: "/drive/v3/about", query: { fields: "user,storageQuota,maxUploadSize" } })
  ),

  google(
    "www",
    "drive.files.list",
    "Search Drive by a provider query and page through metadata.",
    "account",
    metadata,
    "read",
    Schema.Struct({ query: Schema.optionalKey(title), limit }),
    (_, input) => ({
      path: files,
      query: {
        q: input.query ?? "trashed = false",
        pageSize: input.limit,
        fields: "nextPageToken,files(" + fileFields + ")"
      }
    }),
    Schema.Struct({ files: Schema.optionalKey(Schema.Array(Schema.JsonObject)) }),
    true
  ),

  google("www", "drive.files.get", "Read metadata for the bound file.", "file", metadata, "read", empty, (id) => ({
    path: files + "/" + id,
    query: { fields: fileFields, supportsAllDrives: true }
  })),

  google(
    "www",
    "drive.folders.create",
    "Create a folder at the root of My Drive.",
    "account",
    fileWrite,
    "write",
    Schema.Struct({ name: title }),
    (_, input) => ({
      method: "POST",
      path: files,
      body: { name: input.name, mimeType: "application/vnd.google-apps.folder" }
    })
  ),

  google(
    "www",
    "drive.files.rename",
    "Rename the selected file.",
    "file",
    fileWrite,
    "write",
    Schema.Struct({ name: title }),
    (id, body) => ({ method: "PATCH", path: files + "/" + id, query: { supportsAllDrives: true }, body })
  ),

  google(
    "www",
    "drive.files.copy",
    "Make a named copy of the selected file.",
    "file",
    fileWrite,
    "write",
    Schema.Struct({ name: title }),
    (id, body) => ({ method: "POST", path: files + "/" + id + "/copy", query: { supportsAllDrives: true }, body })
  ),

  google(
    "www",
    "drive.files.star",
    "Set the starred state on this file.",
    "file",
    fileWrite,
    "write",
    Schema.Struct({ starred: Schema.Boolean }),
    (id, body) => ({ method: "PATCH", path: files + "/" + id, query: { supportsAllDrives: true }, body })
  ),

  google("www", "drive.files.trash", "Move the selected file to trash.", "file", fileWrite, "delete", empty, (id) => ({
    method: "PATCH",
    path: files + "/" + id,
    query: { supportsAllDrives: true },
    body: { trashed: true }
  })),

  google("www", "drive.files.restore", "Restore this file from trash.", "file", fileWrite, "write", empty, (id) => ({
    method: "PATCH",
    path: files + "/" + id,
    query: { supportsAllDrives: true },
    body: { trashed: false }
  })),

  google(
    "www",
    "drive.revisions.list",
    "List file revisions.",
    "file",
    fileRead,
    "read",
    Schema.Struct({ limit }),
    (id, input) => ({ path: files + "/" + id + "/revisions", query: { pageSize: input.limit } }),
    Schema.Struct({ revisions: Schema.optionalKey(Schema.Array(Schema.JsonObject)) }),
    true
  ),

  google(
    "www",
    "drive.permissions.list",
    "List who can access this file.",
    "file",
    metadata,
    "read",
    Schema.Struct({ limit }),
    (id, input) => ({
      path: files + "/" + id + "/permissions",
      query: {
        pageSize: input.limit,
        supportsAllDrives: true,
        fields: "nextPageToken,permissions(id,emailAddress,role,type,displayName)"
      }
    }),
    Schema.Struct({ permissions: Schema.optionalKey(Schema.Array(Schema.JsonObject)) }),
    true
  ),

  google(
    "www",
    "drive.permissions.share",
    "Share this file with a specific Google user.",
    "file",
    fileWrite,
    "publish",
    Schema.Struct({ emailAddress: title, role: Schema.Literals(["reader", "commenter", "writer"]) }),
    (id, input) => ({
      method: "POST",
      path: files + "/" + id + "/permissions",
      query: { supportsAllDrives: true },
      body: { type: "user", ...input }
    })
  ),

  google(
    "www",
    "drive.permissions.revoke",
    "Remove a specific file permission.",
    "file",
    fileWrite,
    "delete",
    Schema.Struct({ id: identifier }),
    (id, input) => ({
      method: "DELETE",
      path: files + "/" + id + "/permissions/" + input.id,
      query: { supportsAllDrives: true }
    })
  ),

  google(
    "www",
    "drive.comments.list",
    "Read comments on the selected file.",
    "file",
    fileRead,
    "read",
    Schema.Struct({ limit }),
    (id, input) => ({
      path: files + "/" + id + "/comments",
      query: { pageSize: input.limit, fields: "nextPageToken,comments(" + commentFields + ")" }
    }),
    Schema.Struct({ comments: Schema.optionalKey(Schema.Array(Schema.JsonObject)) }),
    true
  ),

  google(
    "www",
    "drive.comments.create",
    "Publish a comment on the selected file.",
    "file",
    fileWrite,
    "publish",
    Schema.Struct({ content: title }),
    (id, body) => ({ method: "POST", path: files + "/" + id + "/comments", query: { fields: commentFields }, body })
  ),

  google(
    "www",
    "drive.comments.reply",
    "Reply to a file comment.",
    "file",
    fileWrite,
    "publish",
    Schema.Struct({ id: identifier, content: title }),
    (id, input) => ({
      method: "POST",
      path: files + "/" + id + "/comments/" + input.id + "/replies",
      query: { fields: "id,content" },
      body: { content: input.content }
    })
  ),

  google(
    "www",
    "drive.comments.delete",
    "Delete a comment from the selected file.",
    "file",
    fileWrite,
    "delete",
    comment,
    (id, input) => ({ method: "DELETE", path: files + "/" + id + "/comments/" + input.id })
  )
]
