import { ResourceList } from "../../../components/ResourceList.tsx"
import { Status } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display, keyOf, title } from "../../../lib/records.ts"

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DeploymentsScreen() {
  const { href } = useScreen()
  return (
    <ResourceList
      render={(rows) => (
        <div className="grid gap-3 p-5">
          {rows.map((row) => (
            <a
              key={keyOf(row)}
              data-record
              href={href("deployments", keyOf(row))}
              className="group flex flex-wrap items-center gap-4 rounded-lg border border-hairline bg-panel/40 px-5 py-4 hover:bg-hover"
            >
              <span className="rounded-md border border-hairline bg-field px-3 py-2 font-mono text-xs">
                v{String(row.version)}
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="font-medium group-hover:underline">{title(row)}</h3>
                <code className="block truncate text-xs text-fg-muted">{display("revision", row.revision)}</code>
              </div>
              {Array.isArray(row.capabilities) && (
                <span className="text-xs text-fg-muted">{row.capabilities.length} capabilities</span>
              )}
              {row.updated != null && <time className="text-xs text-fg-muted">{display("updated", row.updated)}</time>}
              <Status
                row={{ status: row.ready === true ? "Ready" : row.ready === false ? "Unavailable" : row.status }}
              />
            </a>
          ))}
        </div>
      )}
    />
  )
}
