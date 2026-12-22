/**
 * Tabs example: underlined tabs that switch between three views of a workspace.
 * @stability unstable
 * @since 0.0.1
 */
import { Avatar } from "@envoyos/ui/avatar"
import { Tabs, TabsList, TabsPanel, TabsPanels, TabsTab } from "@envoyos/ui/tabs"

const PROJECTS = [
  { id: "prj_1", name: "Website", owner: "Jonah Pierce", members: 6 },
  { id: "prj_2", name: "Mobile app", owner: "Tomás Reyes", members: 4 },
  { id: "prj_3", name: "Design system", owner: "Priya Nair", members: 8 }
]

const ACCOUNT = [
  ["Name", "Ana Silva"],
  ["Email", "ana@example.com"],
  ["Plan", "Team"]
] as const

const ACTIVITY = [
  { id: "a1", name: "Mira Okafor", action: "merged the website redesign", when: "9:41" },
  { id: "a2", name: "Priya Nair", action: "published version 2.4", when: "8:15" },
  { id: "a3", name: "Ana Silva", action: "invited 2 members", when: "Yesterday" },
  { id: "a4", name: "Ana Silva", action: "moved billing to the Team plan", when: "Monday" }
]

/**
 * Underlined tabs that switch between three views of a workspace.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Underline() {
  return (
    <Tabs defaultValue="projects" className="w-full max-w-md self-start">
      <TabsList aria-label="Workspace">
        <TabsTab value="projects">Projects</TabsTab>
        <TabsTab value="account">Account</TabsTab>
        <TabsTab value="activity">Activity</TabsTab>
        <TabsTab value="settings" disabled>
          Settings
        </TabsTab>
      </TabsList>
      <TabsPanels>
        <TabsPanel value="projects">
          <ul className="overflow-hidden rounded-xl shadow-hairline">
            {PROJECTS.map((project) => (
              <li
                key={project.id}
                className="flex h-12 items-center gap-3 px-4 font-medium [&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]"
              >
                <Avatar size="xs" name={project.owner} />
                {project.name}
                <span className="ms-auto text-[13px] font-normal text-fg-muted">{project.members} members</span>
              </li>
            ))}
          </ul>
        </TabsPanel>
        <TabsPanel value="account">
          <dl className="overflow-hidden rounded-xl shadow-hairline">
            {ACCOUNT.map(([key, value]) => (
              <div
                key={key}
                className="flex h-12 items-center justify-between px-4 [&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]"
              >
                <dt className="text-[13px] text-fg-muted">{key}</dt>
                <dd className="m-0 font-medium">{value}</dd>
              </div>
            ))}
          </dl>
        </TabsPanel>
        <TabsPanel value="activity">
          <ul className="flex flex-col gap-3">
            {ACTIVITY.map((entry) => (
              <li key={entry.id} className="flex items-center gap-3 text-sm">
                <Avatar size="xs" name={entry.name} />
                <span className="min-w-0 flex-1 truncate text-fg-muted">
                  <span className="font-medium text-fg">{entry.name}</span> {entry.action}
                </span>
                <span className="shrink-0 text-[13px] text-fg-subtle">{entry.when}</span>
              </li>
            ))}
          </ul>
        </TabsPanel>
      </TabsPanels>
    </Tabs>
  )
}
