/**
 * Readable labels for internal keys, operation names and enum values.
 * @stability unstable
 * @since 0.0.1
 */

const abbreviations = new Map(
  [
    "AI",
    "API",
    "AWS",
    "CSV",
    "Gmail",
    "GitHub",
    "Google",
    "HTML",
    "OIDC",
    "PostgreSQL",
    "S3",
    "SDK",
    "SSH",
    "TCP",
    "UI",
    "WebAuthn",
    "CPU",
    "DNS",
    "HTTP",
    "HTTPS",
    "ID",
    "IP",
    "JSON",
    "MCP",
    "OAuth",
    "RAM",
    "SQL",
    "TLS",
    "URL",
    "UTC",
    "UUID"
  ]
    .map((word) => [word.toLowerCase(), word] as const)
)

/**
 * Connected-service operations whose names read better as a sentence.
 * @stability unstable
 * @category presentation
 * @since 0.0.1
 */
export const operationNames = new Map([
  ["entry.create", "Create entry"],
  ["journal.entry.created", "Entry created"],
  ["storage.object.created", "File added"],
  ["google.gmail.messages.list", "List Gmail messages"],
  ["google.gmail.messages.get", "Read a Gmail message"],
  ["google.gmail.messages.send", "Send a Gmail message"],
  ["google.gmail.drafts.create", "Create a Gmail draft"],
  ["github.issues.list", "List GitHub issues"],
  ["github.issues.create", "Create a GitHub issue"],
  ["posthog.projects.list", "List PostHog projects"],
  ["cloudflare.analytics", "Read Cloudflare analytics"],
  ["vercel.projects.list", "List Vercel projects"],
  ["resend.emails.send", "Send an email with Resend"]
])

/**
 * Turn internal keys into labels. Keep identifiers intact for copying.
 * @stability unstable
 * @category presentation
 * @since 0.0.1
 */
export function humanize(value: string) {
  const operation = operationNames.get(value)
  if (operation) return operation
  if (/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(value) || /^[\da-f]{16,}$/i.test(value)) return value
  if (/[/@:]|\d\.\d/.test(value)) return value

  const text = value.replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z])([A-Z][a-z])/g, "$1 $2")
    .replace(/[._-]+/g, " ").trim()

  return text.split(/\s+/).map((word, index) => {
    const lower = word.toLowerCase()
    const abbreviation = abbreviations.get(lower)

    if (abbreviation) return abbreviation
    if (!index) return word.charAt(0).toUpperCase() + (word === word.toUpperCase() ? lower : word).slice(1)

    return lower
  }).join(" ")
}
