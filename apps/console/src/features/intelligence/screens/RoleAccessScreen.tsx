/**
 * Which model does each AI task of each app.
 * @stability unstable
 * @since 0.0.1
 */
import type { Profile } from "@envoyos/protocol/ai/Profiles"
import { AppIdentities, AppLabel, appName } from "@envoyos/react-host/AppLabel"
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { IllustrationCompute } from "@envoyos/ui/illustrations/infrastructure"
import { SettingsList } from "@envoyos/ui/settings-list"
import { useRouter, useRouterState } from "@tanstack/react-router"
import { AsyncResult } from "effect/reactivity"
import { use } from "react"

import { Choice } from "../../../components/Choice.tsx"
import { EmptyState } from "../../../components/EmptyState.tsx"
import { PageColumn } from "../../../components/PageHeader.tsx"
import { QueryState } from "../../../components/QueryState.tsx"
import { useInstalledApps } from "../../../hooks/useInstalledApps.ts"
import { useScreen } from "../../../hooks/useScreen.ts"
import { budgetsAtom } from "../atoms/budgets.ts"
import { profilesAtom } from "../atoms/profiles.ts"
import { rolesAtom } from "../atoms/roles.ts"
import { NewTask } from "../components/NewTask.tsx"
import { RoleAccessSkeleton } from "../components/RoleAccessSkeleton.tsx"
import { TaskRow } from "../components/TaskRow.tsx"
import { type AppTasks, appTasks } from "../model/appTasks.ts"

const all = "all"

/**
 * One card per app with a row for each of its AI tasks. Picking a model saves it.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RoleAccessScreen() {
  return (
    <QueryState atom={profilesAtom} name="models" pending={<RoleAccessSkeleton />}>
      {(models) => <AppTaskLists models={models} />}
    </QueryState>
  )
}

function AppTaskLists({ models }: { models: ReadonlyArray<typeof Profile.Type> }) {
  const { href } = useScreen()
  const router = useRouter()
  const requested = useRouterState({ select: (state) => new URLSearchParams(state.location.searchStr).get("app") })
  const { applications: result, refresh } = useInstalledApps()
  const declared = useAtomValue(rolesAtom)
  const refreshRoles = useAtomRefresh(rolesAtom)
  const policies = useAtomValue(budgetsAtom)
  const identities = use(AppIdentities)

  if (AsyncResult.isFailure(result)) {
    return (
      <PageColumn kind="form">
        <div role="alert" className="flex flex-wrap items-center gap-3">
          Couldn’t load your apps.
          <Button size="sm" variant="secondary" onClick={refresh}>Retry</Button>
        </div>
      </PageColumn>
    )
  }
  if (!AsyncResult.isSuccess(result) || AsyncResult.isInitial(declared) || AsyncResult.isInitial(policies)) {
    return <RoleAccessSkeleton />
  }

  const lists = appTasks({
    applications: result.value,
    declared: AsyncResult.isSuccess(declared) ? declared.value : [],
    models
  })
  const budgets = AsyncResult.isSuccess(policies) ? policies.value.map(({ config }) => config) : undefined
  const chosen = lists.find(({ app, slug }) => app === requested || slug === requested)
  // An app without AI tasks shows only when it is asked for.
  const shown = chosen ? [chosen] : lists.filter(({ tasks }) => tasks.length)

  if (!models.length) {
    return (
      <EmptyState
        illustration={<IllustrationCompute />}
        title="Choose your models first"
        body="Then pick which one each app uses."
        action={{ label: "Choose models", href: href("models") }}
      />
    )
  }

  return (
    <PageColumn kind="form" className="grid gap-6 pb-16">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
        <div className="w-full @min-[560px]:w-56">
          <Choice
            labelHidden
            label="App"
            options={[all, ...lists.map(({ app }) => app)]}
            value={chosen?.app ?? all}
            render={(app) => app === all ? "All apps" : <AppLabel app={app} />}
            change={(app) =>
              router.history.push(href("ai-access") + (app === all ? "" : "&app=" + encodeURIComponent(app)))}
          />
        </div>
        {chosen && !chosen.installed && <AddTask list={chosen} models={models} />}
      </div>
      {requested && !chosen && <p role="status" className="text-fg-muted">This app isn’t installed.</p>}
      {AsyncResult.isFailure(declared) && (
        <div role="alert" className="flex flex-wrap items-center gap-3">
          Couldn’t load what your apps use AI for.
          <Button size="sm" variant="secondary" onClick={refreshRoles}>Retry</Button>
        </div>
      )}
      {shown.map(({ app, installed, tasks }) => (
        <SettingsList
          key={app}
          aria-label={identities.get(app)?.name ?? appName(app)}
          title={!chosen && <AppLabel app={app} />}
          actions={!chosen && !installed && <AddTask list={{ app, tasks }} models={models} />}
        >
          {tasks.map((task) => <TaskRow key={task.role} task={task} models={models} budgets={budgets} />)}
          {!tasks.length && <p className="px-4 py-3.5 text-[13px] text-fg-muted">This app doesn’t use AI.</p>}
        </SettingsList>
      ))}
    </PageColumn>
  )
}

function AddTask({ list, models }: {
  list: Pick<AppTasks, "app" | "tasks">
  models: ReadonlyArray<typeof Profile.Type>
}) {
  return <NewTask app={list.app} models={models} taken={new Set(list.tasks.map(({ role }) => role))} />
}
