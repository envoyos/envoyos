/**
 * One release reported by the running server: its version, readiness, revision and capabilities.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomValue } from "@envoyos/react/Runtime"
import { buttonVariants } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { ArrowUpRight, RocketIcon } from "@envoyos/ui/icons"
import { Identifier } from "@envoyos/ui/identifier"
import { useParams } from "@tanstack/react-router"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"

import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display } from "../../../lib/displayValue.ts"
import { humanize } from "../../../lib/humanize.ts"
import { pageInfo } from "../../shell/model/sidebar.ts"
import { deploymentsAtom } from "../atoms/deployments.ts"

const links = [pageInfo("applications"), pageInfo("machines"), pageInfo("logs"), pageInfo("traces")]

/**
 * Inspect the release reported by the running server.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DeploymentScreen() {
  const format = useFormat()
  const { href } = useScreen()
  const { deploymentId } = useParams({ from: "/_app/deployments/$deploymentId" })
  const deployments = Option.getOrElse(AsyncResult.value(useAtomValue(deploymentsAtom)), () => [])

  const selected = deployments.find(({ id }) => id === deploymentId)
  if (!selected) return null

  const capabilities = selected.capabilities ?? []
  const version = selected.version.replace(/^v/, "")

  return (
    <section className="@container overflow-hidden rounded-xl border border-hairline">
      <header className="flex flex-wrap items-center justify-between gap-3 bg-panel/50 p-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-field text-fg-muted">
            <RocketIcon size={20} />
          </span>
          <div className="min-w-0">
            <h3 className="flex flex-wrap items-center gap-x-3 gap-y-1 font-medium">
              {version ? "v" + version : "Version unavailable"}
              {selected.ready !== undefined && <StatusValue name={selected.ready ? "Ready" : "Unavailable"} />}
            </h3>
            {selected.updated !== undefined && (
              <p className="mt-1 text-xs text-fg-muted">
                Updated {display("updated", selected.updated, format).replace(/^Today/, "today")}
              </p>
            )}
          </div>
        </div>
        <a href={href("updates")} className={buttonVariants({ variant: "secondary" })}>
          Review updates <ArrowUpRight />
        </a>
      </header>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-5 gap-y-3 border-t border-hairline p-4 text-xs empty:hidden [&_dt]:text-fg-muted">
        <dt>Revision</dt>
        <dd>
          <Identifier value={selected.revision} />
        </dd>
        {!!capabilities.length && (
          <>
            <dt>Capabilities</dt>
            <dd title={capabilities.join(", ")}>{capabilities.map(humanize).join(", ")}</dd>
          </>
        )}
      </dl>
      <nav
        aria-label="Related pages"
        className="grid grid-cols-2 justify-items-start gap-1 border-t border-hairline p-2 @min-[440px]:flex"
      >
        {links.map(([page, label, Icon]) => (
          <a key={page} className={buttonVariants({ variant: "ghost" })} href={href(page)}>
            <Icon className="text-icon-muted" />
            {label}
          </a>
        ))}
      </nav>
    </section>
  )
}
