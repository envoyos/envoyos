// The parts of the API the panel can slow down, hang or break, by the requests they answer.
interface NetworkArea {
  readonly id: string
  readonly label: string
  readonly matches: (method: string, path: string) => boolean
}

const under = (...prefixes: ReadonlyArray<string>) => (_method: string, path: string) =>
  prefixes.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))

export const NETWORK_AREAS: ReadonlyArray<NetworkArea> = [
  { id: "session", label: "Profile and session", matches: under("/tide/auth", "/tide/me") },
  { id: "accounts", label: "Accounts and their numbers", matches: under("/tide/accounts") },
  { id: "settings", label: "Settings", matches: under("/tide/settings") },
  {
    id: "suggestions",
    label: "Suggestion lists and details",
    matches: (method, path) => method === "GET" && under("/tide/suggestions")(method, path)
  },
  {
    id: "moves",
    label: "Suggestion moves and images",
    matches: (method, path) => method !== "GET" && under("/tide/suggestions")(method, path)
  },
  { id: "plan", label: "Week plans and best times", matches: under("/tide/plan") },
  { id: "brief", label: "Morning brief", matches: under("/tide/brief") },
  { id: "memory", label: "Memory", matches: under("/tide/memory") },
  { id: "cycles", label: "Cycles", matches: under("/tide/cycles") },
  { id: "results", label: "Results and audience", matches: under("/tide/results") },
  { id: "ask", label: "Ask", matches: under("/tide/ask") },
  { id: "ai", label: "AI: the models' status and spend", matches: under("/tide/models") },
  {
    id: "captured",
    label: "Posts, people, mentions, activity, feeds",
    matches: under("/tide/library", "/tide/people", "/tide/lists", "/tide/mentions", "/tide/activity", "/tide/feeds")
  },
  { id: "media", label: "Image links", matches: under("/tide/media") },
  {
    id: "security",
    label: "Capture health",
    matches: under("/tide/captures")
  },
  { id: "live", label: "Live stream", matches: under("/tide/events") },
  {
    id: "other",
    label: "Devices, Telegram, the agent's setup",
    matches: under(
      "/tide/devices",
      "/tide/security",
      "/tide/telegram",
      "/tide/mcp"
    )
  }
]

/** The area a request belongs to, if any. */
export const areaOf = (method: string, path: string): string | undefined =>
  NETWORK_AREAS.find((area) => area.matches(method, path))?.id
