/**
 * How the MCP lists show their rows.
 * @stability unstable
 * @since 0.0.1
 */
import { IllustrationTerminal } from "@envoyos/ui/illustrations/workspace"

import { sharedColumns } from "../../../components/columns.tsx"
import { type DisplayRecord, title } from "../../../lib/displayRecord.ts"
import { humanize } from "../../../lib/humanize.ts"
import type { Listing } from "../../../lib/listing.ts"

// These columns in this order. A list never shows the rest, and the ones in `hidden` wait in its display options.
const pick = (...ids: ReadonlyArray<string>) => ids.flatMap((id) => sharedColumns.filter((column) => column.id === id))

/**
 * The apps that connected, with what they may use.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const mcpClientList: Listing<DisplayRecord> = {
  columns: pick("status", "app", "access", "changes", "lastUse", "expires", "created", "audience"),
  hidden: ["expires", "created", "audience"],
  placeholder: "Search connected apps",
  empty: {
    artwork: IllustrationTerminal,
    title: "Let your AI app use your apps",
    guidance: "Copy the server URL and paste it into Claude, Cursor or another AI app."
  }
}

/**
 * The connections those apps have open.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const mcpSessionList: Listing<DisplayRecord> = {
  columns: pick("status", "started", "expires"),
  key: "sessions",
  placeholder: "Search sessions",
  empty: { artwork: IllustrationTerminal, title: "No sessions yet" }
}

/**
 * What the owner's apps offer to a connected app.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const mcpCatalogueList: Listing<DisplayRecord> = {
  columns: pick("app", "kind", "access", "section", "revision"),
  hidden: ["section", "revision"],
  name: (row) => row.section === "Tools" ? humanize(title(row)) : title(row),
  key: "catalogue",
  placeholder: "Search actions",
  empty: {
    artwork: IllustrationTerminal,
    title: "Nothing to offer yet",
    guidance: "What an AI app may do with your apps shows up here."
  }
}

/**
 * What the connected apps did.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const mcpActivityList: Listing<DisplayRecord> = {
  columns: pick("status", "clientName", "started", "trace"),
  hidden: ["trace"],
  name: (row) => humanize(title(row)),
  key: "activity",
  placeholder: "Search activity",
  empty: {
    artwork: IllustrationTerminal,
    title: "No activity yet",
    guidance: "What a connected app does shows up here."
  }
}
