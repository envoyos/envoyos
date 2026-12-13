export const pageTitle = (page: string, count?: number): string =>
  `${page}${count === undefined || count === 0 ? "" : ` (${count})`} | tide`

const sections: Record<string, string> = {
  home: "Review your X accounts, check recent activity and see which posts and replies need your attention in tide.",
  suggestions:
    "Compare suggested replies, edit drafts and decide which conversations to join across your connected X accounts.",
  asks: "Ask tide about posts, explore reply ideas and return to previous conversations without switching accounts.",
  calendar: "Plan upcoming posts, check publishing dates and see how your drafts fit into the week ahead.",
  growth: "Track audience changes, review post results and compare experiments to understand what works on X.",
  library: "Find saved posts and drafts, revisit useful conversations and organize material for future posts.",
  people: "Review people you interact with on X and bring previous conversations and notes into your next reply.",
  activity: "Review recent actions, check account activity and follow the work tide has done on your behalf.",
  settings: "Manage your X accounts, paired devices, AI preferences, spending limits and notification settings in tide."
}

/**
 * Keep private handles and conversation identifiers out of social previews.
 * @stability unstable
 * @category metadata
 * @since 0.0.1
 */
export function describeRoute(path: string) {
  const description = sections[path.split("/")[1] ?? ""] ?? sections.home!
  document.querySelector("meta[name=\"description\"]")?.setAttribute("content", description)
  document.querySelector("meta[property=\"og:description\"]")?.setAttribute("content", description)
}
