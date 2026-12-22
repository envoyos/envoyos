/**
 * The generated `web/src/features/notes/components/WorkspaceBar.tsx`: the current list, its view and its export.
 * @stability unstable
 * @since 0.0.1
 */
import { button, imports } from "../Imports.ts"

/**
 * The generated `WorkspaceBar.tsx` of the notes feature. With `system`, it uses the `@envoyos/ui` kit. With `jobs`,
 * it links the owner to Console runs.
 * @internal
 */
export const workspaceBar = (system: boolean, jobs: boolean) => {
  const { external, local } = button(system, "../../../")

  return imports(
    [external],
    [
      "import type { Workspace } from \"../../../../../shared/Api.ts\"",
      local,
      "import { useWrite } from \"../../../hooks/useWrite.ts\"",
      "import { savePreferences } from \"../atoms/notes.ts\"",
      "import { WorkspacePicker } from \"./WorkspacePicker.tsx\""
    ]
  ) +
    `
function describe({ name, writable, expires }: typeof Workspace.Type) {
  const list = name === "_private"
    ? "Private notes."
    : name.startsWith("test-")
    ? "Test workspace."
    : "Shared list " + name + "."
  const access = writable ? "" : " You can read this list but not change it."
  const ends = expires !== null && new Date(expires).getUTCFullYear() < 9999
    ? " Access ends " + new Date(expires).toLocaleString() + "."
    : ""

  return list + access + ends
}

export function WorkspaceBar({ workspace }: { readonly workspace: typeof Workspace.Type }) {
  const preferences = useWrite(savePreferences)
  const archive = "/api/archive" +
    (workspace.name === "_private" ? "" : "?workspace=" + encodeURIComponent(workspace.name))

  return (
    <section aria-label="Workspace" className="flex flex-col gap-3">
      <p>{describe(workspace)}</p>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="secondary"
          aria-pressed={workspace.compact}
          loading={preferences.pending}
          onClick={() => void preferences.submit({ compact: !workspace.compact })}
        >
          Compact view
        </Button>
        <a href={archive} download="notes.json" className="text-sm underline">Export notes</a>${
          jobs
            ? `
        {workspace.owner && import.meta.env.PROD && (
          <a
            href={"https://console." + location.hostname.split(".").slice(1).join(".") + "/runs"}
            className="text-sm underline"
          >
            Open runs in Console
          </a>
        )}`
            : ""
        }
      </div>
      {preferences.failure && <p role="alert">{preferences.failure}</p>}
      {workspace.owner && <WorkspacePicker current={workspace.name} />}
    </section>
  )
}
`
}
