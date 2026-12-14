/**
 * Server contributions live alongside product adapters. The browser receives descriptors only.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { server } from "@envoyos/mcp/Server"
import { registeredProducts } from "@envoyos/protocol/Application"
import { type Provider, registered } from "@envoyos/search/Providers"
import type { Config, Cron, Layer } from "effect"

import type { ServerConfig } from "../config/ServerConfig.ts"
import { installed } from "./Installed.ts"

/**
 * Keep each layer's inferred requirements until the host provides its dependencies.
 *
 * @stability experimental
 * @category models
 * @since 0.0.1
 */
export interface ApplicationModule {
  readonly id: string
  readonly telegram?: boolean
  readonly http?: {
    readonly extensionOrigin?: Config.Config<string>
    readonly allowsExtension?: (path: string) => boolean
    readonly bodyLimit?: (path: string, method: string) => number
    readonly methods?: ReadonlyArray<"PUT" | "PATCH" | "DELETE">
    readonly headers?: ReadonlyArray<string>
  }
  readonly scheduler?: {
    readonly enabled: Config.Config<boolean>
    readonly schedules: ReadonlyArray<{ readonly name: string; readonly cron: Cron.Cron }>
  }
  readonly search?: ReadonlyArray<Provider>
  readonly mcp?: {
    readonly catalogue: ReadonlyArray<{
      readonly app: string
      readonly name: string
      readonly kind: "Tool" | "Skill" | "Prompt" | "Resource"
      readonly access: "read" | "write"
      readonly description: string
    }>
    readonly registrations: NonNullable<Parameters<typeof server>[2]>
  }
  readonly runtime: (config: ServerConfig) => {
    readonly routes: Layer.Any
    readonly mcpServices: Layer.Any
    readonly worker: Layer.Any
    readonly scheduler: Layer.Any
  }
}

/** An empty registry contributes no layer requirements. @internal */
export interface EmptyRegistration extends ApplicationModule {
  readonly runtime: (config: ServerConfig) => Record<keyof ReturnType<ApplicationModule["runtime"]>, Layer.Layer<never>>
}

const modules = installed satisfies ReadonlyArray<ApplicationModule>

/**
 * Each transport name and Telegram receiver has exactly one owner.
 *
 * @stability experimental
 * @category validation
 * @since 0.0.1
 */
export function validateModules(entries: ReadonlyArray<ApplicationModule>) {
  const apps = new Set<string>()
  const names = new Set<string>()
  for (const entry of entries) {
    if (apps.has(entry.id)) throw new Error("Duplicate server module: " + entry.id)
    apps.add(entry.id)
    for (const item of entry.mcp?.catalogue ?? []) {
      const key = item.kind + ":" + item.name
      if (item.app !== entry.id || names.has(key)) throw new Error("Invalid MCP registration: " + key)
      names.add(key)
    }
    if (entry.search && (!registered(entry.search) || entry.search.some((source) => source.app !== entry.id))) {
      throw new Error("Invalid search owner or route: " + entry.id)
    }
  }
  if (entries.filter((entry) => entry.telegram).length > 1) throw new Error("Duplicate Telegram receiver")
}

validateModules(modules)

for (const product of registeredProducts) {
  const entry: ApplicationModule | undefined = modules.find((item) => item.id === product.id)
  if (Boolean(product.server) !== Boolean(entry)) throw new Error("Missing or unexpected server module: " + product.id)
  for (const event of product.events ?? []) {
    if (event.search && !entry?.search?.some((source) => source.kind === event.resource && source.load)) {
      throw new Error("Missing search provider for " + event.name)
    }
  }
}
for (const entry of modules) {
  if (!registeredProducts.some((product) => product.id === entry.id)) {
    throw new Error("Unknown server module: " + entry.id)
  }
}

/** @internal */
export const enabledModules = (ids: ReadonlyArray<string>) => modules.filter((entry) => ids.includes(entry.id))

/** @internal */
export const extensions = (ids: ReadonlyArray<string>): ReadonlyArray<ApplicationModule> => enabledModules(ids)
