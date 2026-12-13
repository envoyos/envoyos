/**
 * Model access and token limits.
 * @stability unstable
 * @since 0.0.1
 */
import { Collection } from "../../../components/Collection.tsx"
import { ProviderMark } from "../../../components/ProviderMark.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display, keyOf } from "../../../lib/records.ts"
import { ModelSetup } from "../components/ModelSetup.tsx"

/**
 * Inspect the current revision without disclosing vault references.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ModelsScreen() {
  const screen = useScreen()

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5">
        <h2 className="font-semibold">Model profiles</h2>
        <ModelSetup />
      </div>
      <Collection {...screen}>
        {(rows) => (
          <div className="grid gap-3 px-5 pb-16 @min-[700px]:grid-cols-2">
            {rows.map((row) => (
              <article key={keyOf(row)} className="min-w-0 rounded-xl border border-hairline bg-panel/40 p-4">
                <div className="flex items-center gap-3">
                  <ProviderMark provider={String(row.provider)} />
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate font-medium">{String(row.model)}</h3>
                    <p className="text-xs text-fg-muted">{String(row.name)}</p>
                  </div>
                  <span className={row.enabled ? "text-xs text-success" : "text-xs text-fg-muted"}>
                    {row.enabled ? "Enabled" : "Disabled"}
                  </span>
                </div>
                <dl className="my-4 grid grid-cols-3 border-y border-hairline py-3 text-xs tabular-nums">
                  {["context", "maxTokens", "revision"].map((key, i) => (
                    <div key={key}>
                      <dt className="text-fg-muted">{["Context", "Output", "Revision"][i]}</dt>
                      <dd className="mt-1 font-medium">{display(key, row[key])}</dd>
                    </div>
                  ))}
                </dl>
                <div className="flex flex-wrap items-center gap-2 text-xs text-fg-muted">
                  {Array.isArray(row.apps) && row.apps.map((app) => (
                    <span key={app} className="flex items-center gap-1">
                      <ProviderMark provider={String(app)} />
                      {String(app)}
                    </span>
                  ))}
                  {Array.isArray(row.modes) &&
                    row.modes.map((mode) => (
                      <span key={mode} className="rounded-md bg-field px-2 py-1 capitalize">{String(mode)}</span>
                    ))}
                </div>
              </article>
            ))}
          </div>
        )}
      </Collection>
    </>
  )
}
