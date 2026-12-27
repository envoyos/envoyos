/**
 * What a task needs less often: a backup model, its limits and a test.
 * @stability unstable
 * @since 0.0.1
 */
import type { Budget } from "@envoyos/protocol/ai/Budgets"
import { type Profile, workloads } from "@envoyos/protocol/ai/Profiles"
import { useFormat } from "@envoyos/ui/format-provider"
import type { ReactNode } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { providerLabel } from "../../../lib/providers.ts"
import type { AppTask } from "../model/appTasks.ts"
import { ModelTest } from "./ModelTest.tsx"
import { TaskModelSelect } from "./TaskModelSelect.tsx"

const periods = { day: "a day", week: "a week", month: "a month" } as const

function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-6 gap-y-1.5">
      <span className="text-fg-muted">{label}</span>
      {children}
    </div>
  )
}

/**
 * The backup model, which saves when picked, where prompts go, the limits that apply and the test of the current model.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function TaskOptions({ task, title, model, options, budgets, pending, changeBackup }: {
  task: AppTask
  title: string
  model: typeof Profile.Type
  options: ReadonlyArray<typeof Profile.Type>
  budgets: ReadonlyArray<typeof Budget.Type> | undefined
  pending: boolean
  changeBackup: (backup: typeof Profile.Type | undefined) => void
}) {
  const { href } = useScreen()
  const format = useFormat()

  const { app, role, declaration } = task
  const backup = options.find((item) => item.name === task.backup)
  const used = backup ? [model, backup] : [model]
  const hosts = [
    ...new Set(used.map(({ provider }) => provider === "ollama" ? "your own server" : providerLabel("model", provider)))
  ]
  const limits = budgets?.filter((item) =>
    (!item.app || item.app === app) && (!item.role || item.role === role) && !item.agent &&
    (!item.model || used.some((candidate) => candidate.model === item.model)) &&
    (!item.provider || used.some((candidate) => candidate.provider === item.provider))
  )
  const capped = !!limits?.some((limit) =>
    !limit.notifyOnly && !limit.paused && limit.limit > 0 && (!limit.model || limit.model === model.model) &&
    (!limit.provider || limit.provider === model.provider)
  )
  const required = declaration ?? workloads.find((item) => item.app === app && item.role === role)

  return (
    <div className="grid gap-1 px-4 pb-3 text-xs">
      <Line label="Backup model">
        <TaskModelSelect
          className="w-[324px]"
          label={title + " backup"}
          empty="None"
          models={options.filter((item) => item !== model)}
          value={backup}
          pending={pending}
          change={changeBackup}
        />
      </Line>
      <Line label="Prompts go to">
        <span>{new Intl.ListFormat("en").format(hosts)}</span>
      </Line>
      <Line label="Limit">
        <span className="tabular-nums">
          {limits
            ? limits.map((item) =>
              format.money(item.limit) + " " + periods[item.period] +
              (item.paused ? ", blocked" : item.notifyOnly ? ", only warns" : "")
            ).join(" and ") || "None"
            : "Couldn’t load"}
          <a
            className="focus-ring ml-3 rounded-sm text-accent underline decoration-accent/40 underline-offset-2 hover:decoration-accent"
            href={href("budgets") + "&app=" + encodeURIComponent(app)}
          >
            {limits?.length ? "Change" : "Set a limit"}
          </a>
        </span>
      </Line>
      <Line label="Try it">
        <ModelTest
          app={app}
          role={role}
          title={title}
          model={model}
          modes={required?.modes ?? model.modes}
          capped={capped}
        />
      </Line>
    </div>
  )
}
