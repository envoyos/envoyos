/**
 * One release reported by the running server: its version, readiness, revision and capabilities.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomValue } from "@envoyos/react/Runtime"
import { buttonVariants } from "@envoyos/ui/button"
import { Disclosure } from "@envoyos/ui/collapsible"
import { useFormat } from "@envoyos/ui/format-provider"
import { ArrowUpRight, RocketIcon } from "@envoyos/ui/icons"
import { Identifier } from "@envoyos/ui/identifier"
import { useParams } from "@tanstack/react-router"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"

import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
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
    <div className="@container grid min-w-0 gap-4">
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-hairline p-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-field text-fg-muted">
            <RocketIcon size={20} />
          </span>
          <div className="grid min-w-0 gap-0.5">
            <h3 className="flex flex-wrap items-center gap-x-3 gap-y-1 font-medium text-ink">
              {version ? "EnvoyOS " + version : "Version unknown"}
              {selected.ready !== undefined && <StatusValue name={selected.ready ? "Ready" : "Unavailable"} />}
            </h3>
            {selected.updated !== undefined && (
              <p className="text-xs text-fg-muted">Updated {format.ago(selected.updated, Date.now())}</p>
            )}
          </div>
        </div>
        <a href={href("updates")} className={buttonVariants({ variant: "secondary" })}>
          Open updates <ArrowUpRight />
        </a>
      </section>
      <nav aria-label="Related pages" className="grid grid-cols-2 justify-items-start gap-1 @min-[440px]:flex">
        {links.map(([page, label, Icon]) => (
          <a key={page} className={buttonVariants({ variant: "ghost" })} href={href(page)}>
            <Icon className="text-icon-muted" />
            {label}
          </a>
        ))}
      </nav>
      <Disclosure label="Details">
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-5 gap-y-2.5 px-1 text-xs [&_dt]:text-fg-muted">
          <dt>Build</dt>
          <dd>
            <Identifier value={selected.revision} />
          </dd>
          {!!capabilities.length && (
            <>
              <dt>Parts</dt>
              <dd>{capabilities.map(humanize).join(", ")}</dd>
            </>
          )}
        </dl>
      </Disclosure>
    </div>
  )
}
