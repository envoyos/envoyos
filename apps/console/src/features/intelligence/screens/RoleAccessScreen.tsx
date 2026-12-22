/**
 * Map application tasks to compatible model revisions.
 * @stability unstable
 * @since 0.0.1
 */
import type { budget } from "@envoyos/protocol/ai/Budgets"
import { type profile, workloads } from "@envoyos/protocol/ai/Profiles"
import { AppLabel } from "@envoyos/react-host/AppLabel"
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { PlusIcon } from "@envoyos/ui/icons"
import { useRouter, useRouterState } from "@tanstack/react-router"
import { Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { Choice } from "../../../components/Choice.tsx"
import { QueryState } from "../../../components/QueryState.tsx"
import { useInstalledApps } from "../../../hooks/useInstalledApps.ts"
import { useScreen } from "../../../hooks/useScreen.ts"
import { serviceApp } from "../../platform/model/serviceApp.ts"
import { budgetsAtom } from "../atoms/budgets.ts"
import { profilesAtom } from "../atoms/profiles.ts"
import { rolesAtom } from "../atoms/roles.ts"
import { Assignment } from "../components/Assignment.tsx"
import { AssignmentSkeleton, RoleAccessSkeleton } from "../components/RoleAccessSkeleton.tsx"
import { RoleSetup } from "../components/RoleSetup.tsx"

const roleNames = Schema.decodeUnknownOption(Schema.Array(Schema.String))

/**
 * Map application tasks to compatible model revisions.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RoleAccessScreen() {
  return (
    <QueryState atom={profilesAtom} name="model profiles" pending={<RoleAccessSkeleton />}>
      {(profiles) => <RoleAccess profiles={profiles} />}
    </QueryState>
  )
}

function RoleAccess({ profiles }: { profiles: ReadonlyArray<typeof profile.Type> }) {
  const { href } = useScreen()
  const router = useRouter()
  const { applications: result, refresh } = useInstalledApps()
  const requested = useRouterState({ select: (state) => new URLSearchParams(state.location.searchStr).get("app") })
  const discovered = useAtomValue(rolesAtom)
  const refreshRoles = useAtomRefresh(rolesAtom)
  const budgets = useAtomValue(budgetsAtom)

  const applications = result._tag === "Success" ? result.value.map(serviceApp) : []
  const apps = [...new Set([...applications.map((item) => item.id), "system"])]
  const app = applications.find((item) => item.id === requested || item.slug === requested)?.id ?? requested ??
    apps[0] ?? "system"
  const selectedApp = applications.find((item) => item.id === app)

  if (result._tag === "Initial") return <RoleAccessSkeleton />
  if (result._tag === "Failure") {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-3 p-5">
        Couldn’t load applications.
        <Button onClick={refresh}>Retry</Button>
      </div>
    )
  }
  if (!apps.includes(app)) {
    return (
      <section className="mx-auto grid max-w-md justify-items-start gap-3 p-5">
        <h2 className="font-medium">Application unavailable</h2>
        <p className="text-fg-muted">Check that the app is installed before assigning model access.</p>
        <Button variant="secondary" onClick={() => router.history.push(href("ai-access"))}>
          Choose another application
        </Button>
      </section>
    )
  }

  const loadingRoles = AsyncResult.isInitial(discovered) || AsyncResult.isInitial(budgets)
  const declarations = AsyncResult.isSuccess(discovered) ? discovered.value.filter((item) => item.app === app) : []
  const policies = Option.getOrUndefined(
    Option.map(AsyncResult.value(budgets), (items) => items.map(({ config }) => config))
  )
  const assignments = new Map(
    profiles.flatMap((item) =>
      (item.roles ?? []).filter((grant) => grant.app === app).map((grant) => [grant.role, item.name] as const)
    )
  )

  const declared = result.value.find((item) => serviceApp(item).id === app)?.modelRoles
  const roles = new Set([
    ...Option.getOrElse(roleNames(declared), () => []),
    ...workloads.filter((item) => item.app === app).map((item) => item.role),
    ...declarations.map((item) => item.role),
    ...assignments.keys()
  ])

  return (
    <section
      aria-label="Model access"
      className="grid w-full grid-cols-1 gap-3 px-3 pt-4 pb-16 @min-[720px]:px-[22px]"
    >
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto min-w-36 max-w-56 flex-1">
          <Choice
            labelHidden
            label="Application"
            options={apps}
            value={app}
            render={(id) => {
              const item = applications.find((application) => application.id === id)

              return item?.installation ? item.name : <AppLabel app={id} />
            }}
            change={(value) => router.history.push(href("ai-access") + "&app=" + encodeURIComponent(value))}
          />
        </div>
        <RoleSetup app={app} profiles={profiles} />
      </div>
      {AsyncResult.isFailure(discovered) && (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-xs">
          Couldn’t load the app’s roles.
          <Button size="sm" onClick={refreshRoles}>Retry</Button>
        </div>
      )}
      {loadingRoles && <AssignmentSkeleton count={roles.size || 1} />}
      {!loadingRoles && selectedApp?.installation && !roles.size && AsyncResult.isSuccess(discovered) && (
        <p className="text-fg-muted">No roles available. Check that the app is active and has Intelligence access.</p>
      )}
      {!loadingRoles && (!!roles.size || selectedApp && !selectedApp.installation) && (
        <div className="divide-y divide-hairline rounded-xl border border-hairline">
          <div className="hidden grid-cols-[minmax(0,1fr)_44%_9rem] gap-4 rounded-t-xl bg-panel/50 px-4 py-2 text-xs font-medium text-fg-muted @min-[680px]:grid">
            <span>Role</span>
            <span>Model profile</span>
          </div>
          {[...roles].map((role) => (
            <Assignment
              key={JSON.stringify([app, role, profiles.find((item) => item.name === assignments.get(role))?.roles])}
              declaration={declarations.find((item) => item.role === role)}
              budgets={policies}
              app={app}
              role={role}
              profiles={profiles}
            />
          ))}
          {selectedApp && !selectedApp.installation && (
            <NewRole
              key={JSON.stringify([app, ...roles])}
              app={app}
              profiles={profiles}
              roles={roles}
              budgets={policies}
            />
          )}
        </div>
      )}
    </section>
  )
}

function NewRole(
  { app, profiles, roles, budgets }: {
    budgets: ReadonlyArray<typeof budget.Type> | undefined
    app: string
    profiles: ReadonlyArray<typeof profile.Type>
    roles: ReadonlySet<string>
  }
) {
  const [adding, setAdding] = useState(false)

  if (!adding) {
    return (
      <div className="px-2 py-2">
        <Button size="sm" variant="ghost" onClick={() => setAdding(true)}>
          <PlusIcon />Add a role
        </Button>
      </div>
    )
  }

  return (
    <Assignment
      app={app}
      role=""
      budgets={budgets}
      profiles={profiles}
      draft={{ taken: roles, cancel: () => setAdding(false) }}
    />
  )
}
