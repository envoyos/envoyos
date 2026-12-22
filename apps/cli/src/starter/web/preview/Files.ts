/**
 * The browser preview of a data app, one template module per file. It serves the app's own API from a made-up world
 * inside the page, on the shared `@envoyos/preview` kit, and loads only behind `?preview`.
 * @stability unstable
 * @since 0.0.1
 */
import { notesActions } from "./actions/Notes.ts"
import { sharingActions } from "./actions/Sharing.ts"
import { cast } from "./Cast.ts"
import { access } from "./handlers/Access.ts"
import { notesHandlers } from "./handlers/Notes.ts"
import { server } from "./handlers/Server.ts"
import { sharingHandlers } from "./handlers/Sharing.ts"
import { install } from "./Install.ts"
import { notesSection } from "./panel/NotesSection.ts"
import { pages } from "./panel/Pages.ts"
import { previewPanel } from "./panel/PreviewPanel.ts"
import { sharingSection } from "./panel/SharingSection.ts"
import { panelStyle } from "./panel/Style.ts"
import { previewTest } from "./PreviewTest.ts"
import { notesWorld } from "./world/Notes.ts"
import { sharingWorld } from "./world/Sharing.ts"
import { world } from "./world/World.ts"

const root = "web/src/preview/"

/**
 * Every preview file of a data app, keyed by path, plus its browser test.
 * @internal
 */
export const previewFiles: Record<string, string> = {
  [root + "install.ts"]: install,
  [root + "cast.ts"]: cast,
  [root + "world/world.ts"]: world,
  [root + "world/notes.ts"]: notesWorld,
  [root + "world/sharing.ts"]: sharingWorld,
  [root + "actions/notes.ts"]: notesActions,
  [root + "actions/sharing.ts"]: sharingActions,
  [root + "handlers/access.ts"]: access,
  [root + "handlers/notes.ts"]: notesHandlers,
  [root + "handlers/sharing.ts"]: sharingHandlers,
  [root + "handlers/server.ts"]: server,
  [root + "panel/pages.ts"]: pages,
  [root + "panel/NotesSection.tsx"]: notesSection,
  [root + "panel/SharingSection.tsx"]: sharingSection,
  [root + "panel/PreviewPanel.tsx"]: previewPanel,
  [root + "panel/panel.css"]: panelStyle,
  "test/Preview.test.ts": previewTest
}
