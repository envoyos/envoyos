import { appName } from "../../../lib/identity.ts"
// Home's single-key shortcuts: the list binds them and the hint lists them.

/** J and K move between suggestions; the other keys act on the one in focus. */
export const HOME_KEYS = [
  { key: "J", action: "next", label: "Next suggestion" },
  { key: "K", action: "previous", label: "Previous suggestion" },
  { key: "O", action: "open", label: "Open in X" },
  { key: "A", action: "ask", label: `Ask ${appName} about the post` },
  { key: "C", action: "copy", label: "Copy text" },
  { key: "P", action: "schedule", label: "Schedule…" },
  { key: "L", action: "keep", label: "Keep for later" },
  { key: "D", action: "done", label: "I posted it" },
  { key: "E", action: "edit", label: "Edit" },
  { key: "N", action: "note", label: "Note for your agent" },
  { key: "S", action: "skip", label: "Skip…" }
] as const
