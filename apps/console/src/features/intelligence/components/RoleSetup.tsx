/**
 * Link the current application to provider, model and budget configuration.
 * @stability unstable
 * @since 0.0.1
 */
import type { profile } from "@envoyos/protocol/AI"
import { useQuery } from "@envoyos/react/Requests"

import { useScreen } from "../../../hooks/useScreen.ts"

/** @internal */
export function RoleSetup(
  { app, name, profiles }: { app: string; name: string; profiles: ReadonlyArray<typeof profile.Type> }
) {
  const { operator, view, href } = useScreen()
  const list = { ...view, id: "", before: "" }
  const { result: providers } = useQuery(operator.list({ ...list, page: "providers" }))
  const { result: budgets } = useQuery(operator.list({ ...list, page: "budgets" }))
  const budget = budgets._tag === "Success" &&
    budgets.value.some((policy) => policy.app === app && !policy.notifyOnly && !policy.paused)
  const anyEnabled = profiles.some((profile) => profile.enabled)

  const steps = [
    [
      providers._tag === "Success" && providers.value.length ? "Review providers" : "Connect a provider",
      href("providers")
    ],
    [anyEnabled ? "Review model profiles" : "Create a model profile", href("models")],
    [budget ? "Review limits" : "Set a budget", href("budgets") + "&app=" + encodeURIComponent(app)]
  ] as const

  return (
    <section className="rounded-lg border border-hairline bg-panel p-4 wrap-anywhere">
      <h3 className="font-medium">Set up Intelligence for {name}</h3>
      <p className="mt-1 text-xs text-fg-muted">
        Choose a compatible model for each task below. Leave a role unassigned to keep it off.
      </p>
      <div className="mt-3 grid gap-2 @xl:grid-cols-3">
        {steps.map(([label, link], index) => (
          <a
            key={link}
            href={link}
            className="flex items-center gap-2 rounded-md border border-hairline px-3 py-2 text-xs font-medium hover:bg-hover focus-ring"
          >
            <span className="grid size-5 shrink-0 place-items-center rounded-full bg-field tabular-nums text-fg-muted">
              {index + 1}
            </span>
            {label}
          </a>
        ))}
      </div>
    </section>
  )
}
