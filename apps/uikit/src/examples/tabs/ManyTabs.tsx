/**
 * Tabs example: more tabs than fit, so the list scrolls sideways.
 * @stability unstable
 * @since 0.0.1
 */
import { Tabs, TabsList, TabsPanel, TabsPanels, TabsTab } from "@envoyos/ui/tabs"

const SECTIONS = [
  { value: "overview", label: "Overview", note: "Name, logo and the workspace URL." },
  { value: "projects", label: "Projects", note: "Who can create projects, and the default template." },
  { value: "members", label: "Members", note: "13 members and 2 pending invites." },
  { value: "billing", label: "Billing", note: "Team plan, renews on January 9." },
  { value: "integrations", label: "Integrations", note: "GitHub, Slack and Linear are connected." },
  { value: "security", label: "Security", note: "Passkeys required, sessions expire after 30 days." },
  { value: "audit-log", label: "Audit log", note: "Every change to settings, kept for a year." }
]

/**
 * More tabs than fit, so the list scrolls sideways.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function ManyTabs() {
  return (
    <Tabs defaultValue="overview" className="w-full max-w-[360px]">
      <TabsList aria-label="Settings">
        {SECTIONS.map((section) => (
          <TabsTab key={section.value} value={section.value}>
            {section.label}
          </TabsTab>
        ))}
      </TabsList>
      <TabsPanels>
        {SECTIONS.map((section) => (
          <TabsPanel key={section.value} value={section.value} className="pt-3 text-sm text-fg-muted">
            {section.note}
          </TabsPanel>
        ))}
      </TabsPanels>
    </Tabs>
  )
}
