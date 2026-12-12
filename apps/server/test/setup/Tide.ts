import { Effect, ManagedRuntime } from "effect"
import type { TestProject } from "vitest/node"
import { Postgres } from "./Postgres.ts"

declare module "vitest" {
  interface ProvidedContext {
    tideConnection: Record<string, string>
  }
}

export default async function setup(project: TestProject) {
  const runtime = ManagedRuntime.make(Postgres.storage)
  try {
    const connection = await runtime.runPromise(Effect.map(Postgres, (db) => db.connection))
    project.provide("tideConnection", connection)
    return () => runtime.dispose()
  } catch (error) {
    await runtime.dispose()
    throw error
  }
}
