/**
 * YouTube channel reads, playlist management and comment publication.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

import { identifier, items, title } from "../Contract.ts"
import { google } from "./Adapter.ts"

const write = ["youtube.force-ssl", "youtube"]

const read = ["youtube.readonly", ...write]

const root = "/youtube/v3/"

const limit = Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 50 })))

const compact = Schema.Struct({ limit })

const one = Schema.Struct({ id: identifier })

const part = "snippet,contentDetails"

/**
 * Account-scoped YouTube actions on the authenticated channel.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const youtube = [
  google(
    "youtube",
    "youtube.channels.list",
    "List owned channels and their statistics.",
    "account",
    read,
    "read",
    compact,
    (_, input) => ({
      path: root + "channels",
      query: { mine: true, part: part + ",statistics", maxResults: input.limit }
    }),
    items,
    true
  ),

  google(
    "youtube",
    "youtube.playlists.list",
    "List owned playlists.",
    "account",
    read,
    "read",
    compact,
    (_, input) => ({ path: root + "playlists", query: { mine: true, part, maxResults: input.limit } }),
    items,
    true
  ),

  google(
    "youtube",
    "youtube.playlists.create",
    "Create a private playlist.",
    "account",
    write,
    "write",
    Schema.Struct({ title }),
    (_, snippet) => ({
      method: "POST",
      path: root + "playlists",
      query: { part: "snippet,status" },
      body: { snippet, status: { privacyStatus: "private" } }
    })
  ),

  google("youtube", "youtube.playlists.delete", "Delete a playlist.", "account", write, "delete", one, (_, input) => ({
    method: "DELETE",
    path: root + "playlists",
    query: { id: input.id }
  })),

  google(
    "youtube",
    "youtube.playlistItems.list",
    "List the videos in a playlist.",
    "account",
    read,
    "read",
    Schema.Struct({ playlistId: identifier, limit }),
    (_, input) => ({
      path: root + "playlistItems",
      query: { playlistId: input.playlistId, part, maxResults: input.limit }
    }),
    items,
    true
  ),

  google(
    "youtube",
    "youtube.playlistItems.add",
    "Add a video to a playlist.",
    "account",
    write,
    "publish",
    Schema.Struct({ playlistId: identifier, videoId: identifier }),
    (_, { playlistId, videoId }) => ({
      method: "POST",
      path: root + "playlistItems",
      query: { part: "snippet" },
      body: { snippet: { playlistId, resourceId: { kind: "youtube#video", videoId } } }
    })
  ),

  google(
    "youtube",
    "youtube.playlistItems.remove",
    "Remove one item from a playlist.",
    "account",
    write,
    "delete",
    one,
    (_, input) => ({ method: "DELETE", path: root + "playlistItems", query: { id: input.id } })
  ),

  google(
    "youtube",
    "youtube.search",
    "Search videos, playlists and channels.",
    "account",
    read,
    "read",
    Schema.Struct({ query: title, limit }),
    (_, input) => ({ path: root + "search", query: { part: "snippet", q: input.query, maxResults: input.limit } }),
    items,
    true
  ),

  google(
    "youtube",
    "youtube.videos.get",
    "Get video metadata and statistics.",
    "account",
    read,
    "read",
    one,
    (_, input) => ({ path: root + "videos", query: { part: part + ",statistics,status", id: input.id } }),
    items
  ),

  google(
    "youtube",
    "youtube.subscriptions.list",
    "List subscriptions for this channel.",
    "account",
    read,
    "read",
    compact,
    (_, input) => ({ path: root + "subscriptions", query: { part, mine: true, maxResults: input.limit } }),
    items,
    true
  ),

  google(
    "youtube",
    "youtube.comments.list",
    "List a video's comment threads.",
    "account",
    ["youtube.force-ssl"],
    "read",
    Schema.Struct({ videoId: identifier, limit }),
    (_, input) => ({
      path: root + "commentThreads",
      query: { part: "snippet,replies", videoId: input.videoId, maxResults: input.limit }
    }),
    items,
    true
  ),

  google(
    "youtube",
    "youtube.comments.reply",
    "Post a public reply to a comment.",
    "account",
    ["youtube.force-ssl"],
    "publish",
    Schema.Struct({ parentId: identifier, textOriginal: title }),
    (_, snippet) => ({ method: "POST", path: root + "comments", query: { part: "snippet" }, body: { snippet } })
  )
]
