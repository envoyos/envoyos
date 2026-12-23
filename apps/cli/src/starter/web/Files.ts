/**
 * The browser half of a generated app, one template module per file. A static app is one screen. A data app follows
 * the house layout: routes, then features with atoms, model, components and screens, plus a preview behind `?preview`.
 * @stability unstable
 * @since 0.0.1
 */
import { platformVersion } from "@envoyos/protocol/Version"

import { client } from "./Client.ts"
import { plainButton } from "./components/Button.ts"
import { checkboxField } from "./components/CheckboxField.ts"
import { confirmButton } from "./components/ConfirmButton.ts"
import { loadFailure } from "./components/LoadFailure.ts"
import { textField } from "./components/TextField.ts"
import { countClient } from "./count/Client.ts"
import { count, countTest } from "./count/Count.ts"
import { countScreen } from "./count/CountScreen.ts"
import { document } from "./Document.ts"
import { useWrite } from "./hooks/UseWrite.ts"
import { api } from "./lib/Api.ts"
import { endpointWrite } from "./lib/EndpointWrite.ts"
import { failureMessage } from "./lib/FailureMessage.ts"
import { fieldError } from "./lib/FieldError.ts"
import { previewGate } from "./lib/Preview.ts"
import { session } from "./lib/Session.ts"
import { notesAtoms } from "./notes/Atoms.ts"
import { noteEditor } from "./notes/NoteEditor.ts"
import { noteForm } from "./notes/NoteForm.ts"
import { noteList } from "./notes/NoteList.ts"
import { noteScreen } from "./notes/NoteScreen.ts"
import { notesScreen } from "./notes/NotesScreen.ts"
import { remindButton } from "./notes/RemindButton.ts"
import { workspaceBar } from "./notes/WorkspaceBar.ts"
import { workspaceForm } from "./notes/WorkspaceForm.ts"
import { workspacePicker } from "./notes/WorkspacePicker.ts"
import { previewFiles } from "./preview/Files.ts"
import { router } from "./Router.ts"
import { appRoute } from "./routes/App.ts"
import { noteRoute } from "./routes/Note.ts"
import { notesRoute } from "./routes/Notes.ts"
import { rootRoute } from "./routes/Root.ts"
import { routeTree } from "./RouteTree.ts"
import { sharingAtoms } from "./sharing/Atoms.ts"
import { shareEditor } from "./sharing/ShareEditor.ts"
import { shareForm } from "./sharing/ShareForm.ts"
import { shareList } from "./sharing/ShareList.ts"
import { sharingPanel } from "./sharing/SharingPanel.ts"
import { style } from "./Style.ts"
import { viteConfig } from "./ViteConfig.ts"

/**
 * The packages the browser half imports at runtime and builds with. The versions match the workspace.
 * @internal
 */
export const webDependencies = (system: boolean, tool: boolean) => ({
  dependencies: {
    ...system && { "@envoyos/ui": platformVersion },
    ...!tool && {
      "@effect/atom-react": "4.2.2",
      "@envoyos/preview": platformVersion,
      "@envoyos/react": platformVersion,
      "@tanstack/react-form": "1.33.6",
      "@tanstack/react-router": "1.171.0"
    },
    react: "19.3.1",
    "react-dom": "19.3.1"
  },
  devDependencies: {
    "@tailwindcss/vite": "4.3.5",
    ...!tool && { "@tanstack/router-plugin": "1.170.1" },
    "@types/react": "19.3.4",
    "@types/react-dom": "19.3.0",
    "@vitejs/plugin-react": "6.4.0",
    tailwindcss: "4.3.5",
    vite: "8.4.5"
  }
})

/**
 * Every browser file of a generated app, keyed by path. With `tool`, only the one-screen word counter.
 * @internal
 */
export function webFiles(
  id: string,
  name: string,
  system: boolean,
  tool: boolean,
  jobs: boolean
): Record<string, string> {
  const shell = {
    "web/index.html": document(name),
    "web/vite.config.ts": viteConfig(tool, system),
    "web/src/style.css": style(system)
  }

  if (tool) {
    return {
      ...shell,
      "web/src/client.tsx": countClient(name, system),
      "web/src/features/count/model/count.ts": count,
      "web/src/features/count/screens/CountScreen.tsx": countScreen(system),
      "test/Count.test.ts": countTest
    }
  }

  const notes = "web/src/features/notes/"
  const sharing = "web/src/features/sharing/"

  return {
    ...shell,
    "web/src/client.tsx": client(id, system),
    "web/src/router.tsx": router,
    "web/src/routeTree.gen.ts": routeTree,
    "web/src/routes/__root.tsx": rootRoute,
    "web/src/routes/_app.tsx": appRoute(name),
    "web/src/routes/_app/index.tsx": notesRoute,
    "web/src/routes/_app/notes/$noteId.tsx": noteRoute,
    "web/src/lib/api.ts": api,
    "web/src/lib/endpointWrite.ts": endpointWrite,
    "web/src/lib/failureMessage.ts": failureMessage,
    "web/src/lib/fieldError.ts": fieldError,
    "web/src/lib/preview.ts": previewGate(id),
    "web/src/lib/session.ts": session,
    "web/src/hooks/useWrite.ts": useWrite,
    ...!system && { "web/src/components/Button.tsx": plainButton },
    "web/src/components/CheckboxField.tsx": checkboxField(system),
    "web/src/components/ConfirmButton.tsx": confirmButton(system),
    "web/src/components/LoadFailure.tsx": loadFailure(system),
    "web/src/components/TextField.tsx": textField(system),
    [notes + "atoms/notes.ts"]: notesAtoms,
    [notes + "model/noteForm.ts"]: noteForm,
    [notes + "model/workspaceForm.ts"]: workspaceForm,
    [notes + "components/NoteEditor.tsx"]: noteEditor(system),
    [notes + "components/NoteList.tsx"]: noteList(system),
    [notes + "components/RemindButton.tsx"]: remindButton(system),
    [notes + "components/WorkspaceBar.tsx"]: workspaceBar(system, jobs),
    [notes + "components/WorkspacePicker.tsx"]: workspacePicker(system),
    [notes + "screens/NotesScreen.tsx"]: notesScreen,
    [notes + "screens/NoteScreen.tsx"]: noteScreen(system),
    [sharing + "atoms/sharing.ts"]: sharingAtoms,
    [sharing + "model/shareForm.ts"]: shareForm,
    [sharing + "components/ShareEditor.tsx"]: shareEditor(system),
    [sharing + "components/ShareList.tsx"]: shareList,
    [sharing + "components/SharingPanel.tsx"]: sharingPanel(system),
    ...previewFiles
  }
}
