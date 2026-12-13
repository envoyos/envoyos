import { useScreen } from "../../../hooks/useScreen.ts"
import { display } from "../../../lib/records.ts"

/**
 * Inspect the release reported by the running server.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DeploymentScreen() {
  const { selected, href } = useScreen()
  if (!selected) return null
  const capabilities = Array.isArray(selected.capabilities) ? selected.capabilities : []
  return (
    <section className="rounded-lg border border-hairline bg-panel/50 p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-xl font-medium">Release {display("version", selected.version)}</h3>
        <code className="break-all text-xs text-fg-muted">{display("revision", selected.revision)}</code>
      </div>
      {typeof selected.ready === "boolean" && (
        <p className="my-3">{selected.ready ? "Server ready" : "Server not ready"}</p>
      )}
      {!!capabilities.length && (
        <>
          <h4 className="mt-5 text-xs text-fg-muted">Reported capabilities</h4>
          <ul className="my-3 flex flex-wrap gap-2">
            {capabilities.map((item) => (
              <li key={String(item)} className="rounded bg-field px-2 py-1 text-xs">{String(item)}</li>
            ))}
          </ul>
        </>
      )}
      <nav className="mt-4 flex flex-wrap gap-4 border-t border-hairline pt-4 text-xs">
        {(["applications", "machines", "logs", "traces"] as const).map((page) => (
          <a className="capitalize hover:underline" key={page} href={href(page)}>{page}</a>
        ))}
      </nav>
    </section>
  )
}
