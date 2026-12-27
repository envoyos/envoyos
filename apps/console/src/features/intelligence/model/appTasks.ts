/**
 * The AI tasks of every app, and which models can do them. The API calls a task a role.
 * @stability unstable
 * @since 0.0.1
 */
import { Assignment, type Profile, supports, workloads } from "@envoyos/protocol/ai/Profiles"
import { Option, Schema } from "effect"

import type { DisplayRecord } from "../../../lib/displayRecord.ts"
import { serviceApp } from "../../platform/model/serviceApp.ts"
import type { DeclaredRole } from "./roles.ts"

type Model = typeof Profile.Type

/**
 * One task of an app, with the model that does it now.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface AppTask {
  readonly app: string
  readonly role: string
  readonly declaration: DeclaredRole | undefined
  readonly model: Model | undefined
  readonly backup: string | undefined
}

/**
 * One app with its tasks. The owner can add tasks to an app the server registers without installing it, because such an
 * app has no manifest that declares them.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface AppTasks {
  readonly app: string
  readonly slug: string
  readonly installed: boolean
  readonly tasks: ReadonlyArray<AppTask>
}

const roleNames = Schema.decodeUnknownOption(Schema.Array(Schema.String))

/**
 * Every app's tasks: the declared ones, the server's own and those that have a model already. The system comes last.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function appTasks({ applications, declared, models }: {
  applications: ReadonlyArray<DisplayRecord>
  declared: ReadonlyArray<DeclaredRole>
  models: ReadonlyArray<Model>
}): ReadonlyArray<AppTasks> {
  const grants = models.flatMap((model) => (model.roles ?? []).map((grant) => ({ ...grant, model })))
  const apps = applications.map((row) => ({
    ...serviceApp(row),
    names: Option.getOrElse(roleNames(row.modelRoles), () => [])
  }))

  return [
    ...apps.map(({ id, slug, installation, names }) => ({ app: id, slug, installed: !!installation, names })),
    { app: "system", slug: "system", installed: true, names: [] }
  ].map(({ app, slug, installed, names }) => {
    const roles = new Set([
      ...names,
      ...workloads.filter((item) => item.app === app).map((item) => item.role),
      ...declared.filter((item) => item.app === app).map((item) => item.role),
      ...grants.filter((grant) => grant.app === app).map((grant) => grant.role)
    ])

    return {
      app,
      slug,
      installed,
      tasks: [...roles].map((role) => {
        const grant = grants.find((item) => item.app === app && item.role === role)

        return {
          app,
          role,
          declaration: declared.find((item) => item.app === app && item.role === role),
          model: grant?.model,
          backup: grant?.fallback
        }
      })
    }
  })
}

/**
 * The enabled models that can do a task.
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export function fittingModels(
  models: ReadonlyArray<Model>,
  { app, role, declaration }: Pick<AppTask, "app" | "role" | "declaration">
): ReadonlyArray<Model> {
  return models.filter((model) =>
    model.enabled && supports(model, app, role) &&
    (!declaration || declaration.modes.every((mode) => model.modes.includes(mode)) &&
        (!declaration.tools || model.tools) && (!declaration.streaming || model.streaming))
  )
}

/**
 * The change that gives a task to `model`, or takes AI away from it without one. Choosing a hosted model is the
 * owner's permission to send the task's prompts there, and choosing a backup from another provider is the permission to
 * fall back to it.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function assignment(
  { app, role, previous, model, backup }: {
    app: string
    role: string
    previous: string | undefined
    model: Model | undefined
    backup?: Model | undefined
  }
): typeof Assignment.Type {
  const hosted = [model, backup].some((item) => item && item.provider !== "ollama")

  return {
    app,
    role,
    previous: previous ?? null,
    profile: model?.name ?? null,
    ...model && backup && { fallback: backup.name },
    ...model && hosted && { allowExternal: true },
    ...model && backup && backup.provider !== model.provider && { allowCrossProvider: true }
  }
}

/**
 * The values of a new task. `taken` holds the names of the app's other tasks.
 *
 * ```ts
 * import { Option, Schema } from "effect"
 * import { newTaskForm } from "./features/intelligence/model/appTasks.ts"
 *
 * const decode = Schema.decodeUnknownOption(newTaskForm(new Set(["reports"])))
 * Option.isNone(decode({ role: "reports", model: "smart" })) // true: the app has this task
 * ```
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const newTaskForm = (taken: ReadonlySet<string>) => {
  const valid = Schema.is(Assignment.fields.role)

  return Schema.Struct({
    role: Schema.String.check(
      Schema.makeFilter((role) => valid(role) || "Use a short name without spaces."),
      Schema.makeFilter((role) => !taken.has(role) || "The app already has this task.")
    ),
    model: Schema.String.check(Schema.makeFilter((model) => model !== "" || "Choose a model."))
  })
}
