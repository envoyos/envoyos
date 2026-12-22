/**
 * Tabs example: tabs with a leading icon and a count, in both variants.
 * @stability unstable
 * @since 0.0.1
 */
import { Badge } from "@envoyos/ui/badge"
import { ActivityIcon, FolderIcon, UserIcon } from "@envoyos/ui/icons"
import { Tabs, TabsList, TabsTab } from "@envoyos/ui/tabs"

/**
 * Tabs with a leading icon and a count, in both variants.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function WithIcons() {
  return (
    <>
      <Tabs defaultValue="projects">
        <TabsList aria-label="Workspace">
          <TabsTab value="projects">
            <FolderIcon aria-hidden="true" />
            Projects
            <Badge size="sm">6</Badge>
          </TabsTab>
          <TabsTab value="account">
            <UserIcon aria-hidden="true" />
            Account
          </TabsTab>
          <TabsTab value="activity">
            <ActivityIcon aria-hidden="true" />
            Activity
            <Badge size="sm" tone="accent">
              4
            </Badge>
          </TabsTab>
        </TabsList>
      </Tabs>
      <Tabs defaultValue="projects">
        <TabsList variant="pill" aria-label="Workspace">
          <TabsTab value="projects">
            <FolderIcon aria-hidden="true" />
            Projects
          </TabsTab>
          <TabsTab value="account">
            <UserIcon aria-hidden="true" />
            Account
          </TabsTab>
          <TabsTab value="activity">
            <ActivityIcon aria-hidden="true" />
            Activity
          </TabsTab>
        </TabsList>
      </Tabs>
    </>
  )
}
