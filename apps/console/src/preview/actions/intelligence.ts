/**
 * The intelligence domain's actions: pure transitions over provider keys, profiles, role assignments, budgets, AI
 * requests and the instruction library, named `intelligence.<verb>`. Write handlers and the panel use the same ones,
 * so both replay after a reload. The agent and MCP actions live in `agents.ts` and join `intelligenceActions` here.
 * @stability unstable
 * @since 0.0.1
 */
import * as Store from "@envoyos/preview/Store"
import type { Assignment, Profile } from "@envoyos/protocol/ai/Profiles"
import type { Instruction, Memory } from "@envoyos/protocol/Library"
import { Conflict, Missing, Reauthorize } from "@envoyos/sdk/Errors"
import type { Provider } from "@envoyos/sdk/Intelligence"
import { Result } from "effect"

import { previewId } from "../ids.ts"
import type { IntelligenceSlice } from "../world/intelligence.ts"
import type { World } from "../world/World.ts"
import { agentActions } from "./agents.ts"
import { spendActions } from "./spend.ts"

type Outcome<E> = Result.Result<Store.Change<World>, E>

const update = (world: World, patch: Partial<IntelligenceSlice>): World => ({
  ...world,
  intelligence: { ...world.intelligence, ...patch }
})

/**
 * The first id of `kind` from `start` that no record in `taken` uses, so a new record never reuses a removed one's id
 * within one world and replay picks the same id again.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const nextId = (kind: Parameters<typeof previewId>[0], taken: ReadonlyArray<string>, start = 1000) => {
  const used = new Set(taken)
  let index = start + taken.length
  while (used.has(previewId(kind, index))) index++

  return previewId(kind, index)
}

const providerNames: Record<typeof Provider.Type, string> = {
  anthropic: "Anthropic",
  openai: "OpenAI",
  google: "Google",
  openrouter: "OpenRouter",
  cloudflare: "Cloudflare",
  ollama: "Ollama",
  compatible: "Compatible"
}

/**
 * Store a provider key under `name`. A second key with the same name conflicts.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const connectProvider = Store.defineAction(
  "intelligence.connectProvider",
  (world: World, id: string, provider: typeof Provider.Type, name: string | null) => {
    const label = name ?? providerNames[provider]
    if (world.intelligence.connections.some((item) => item.id === id || item.name === label)) {
      return Result.fail(new Conflict({ reason: "Duplicate" }))
    }

    return Store.change(update(world, {
      connections: [...world.intelligence.connections, {
        id,
        provider,
        name: label,
        createdAt: world.now,
        rotatedAt: null,
        lastUsedAt: null,
        enabled: true
      }]
    }))
  }
)

/**
 * Remove a provider key. Profiles that used it stay, disabled, until the owner picks another key.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const disconnectProvider = Store.defineAction(
  "intelligence.disconnectProvider",
  (world: World, id: string) =>
    world.intelligence.connections.some((item) => item.id === id)
      ? Store.change(update(world, {
        connections: world.intelligence.connections.filter((item) => item.id !== id),
        failing: world.intelligence.failing.filter((item) => item !== id),
        profiles: world.intelligence.profiles.map((item) => item.connection === id ? { ...item, enabled: false } : item)
      }))
      : Result.fail(new Missing({}))
)

/**
 * Rotate a provider key, or turn it on or off. A rotated key passes its next test again.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const changeProvider = Store.defineAction(
  "intelligence.changeProvider",
  (world: World, id: string, change: { readonly rotate: true } | { readonly enabled: boolean }) =>
    world.intelligence.connections.some((item) => item.id === id)
      ? Store.change(update(world, {
        connections: world.intelligence.connections.map((item) =>
          item.id !== id ? item : "rotate" in change ? { ...item, rotatedAt: world.now } : { ...item, ...change }
        ),
        failing: "rotate" in change
          ? world.intelligence.failing.filter((item) => item !== id)
          : world.intelligence.failing
      }))
      : Result.fail(new Missing({}))
)

/**
 * Make the provider refuse a key, as an expired or revoked key does, or accept it again.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const failProvider = Store.defineAction(
  "intelligence.failProvider",
  (world: World, id: string, failing: boolean) =>
    world.intelligence.connections.some((item) => item.id === id)
      ? Store.change(update(world, {
        failing: failing
          ? [...world.intelligence.failing.filter((item) => item !== id), id]
          : world.intelligence.failing.filter((item) => item !== id)
      }))
      : Result.fail(new Missing({}))
)

/**
 * Test a provider key. A key the provider refuses answers `Reauthorize`; a working one records its use.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const testProvider = Store.defineAction(
  "intelligence.testProvider",
  (world: World, id: string): Outcome<Missing | Reauthorize> => {
    if (!world.intelligence.connections.some((item) => item.id === id)) return Result.fail(new Missing({}))
    if (world.intelligence.failing.includes(id)) return Result.fail(new Reauthorize({ connection: id }))

    return Store.change(update(world, {
      connections: world.intelligence.connections.map((item) =>
        item.id === id ? { ...item, lastUsedAt: world.now } : item
      )
    }))
  }
)

/**
 * Save a model profile. A profile saved over a newer revision than it read conflicts.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const saveProfile = Store.defineAction(
  "intelligence.saveProfile",
  (world: World, profile: typeof Profile.Type) => {
    const current = world.intelligence.profiles.find((item) => item.name === profile.name)
    if (current && profile.revision !== undefined && (current.revision ?? 1) > profile.revision) {
      return Result.fail(new Conflict({}))
    }
    const saved = { ...profile, revision: (current?.revision ?? 0) + 1 }
    // One profile holds each default.
    const others = world.intelligence.profiles.map((item) =>
      profile.default && item.default === profile.default ? { ...item, default: null } : item
    )

    return Store.change(update(world, {
      profiles: current
        ? others.map((item) => item.name === profile.name ? saved : item)
        : [...others, saved]
    }))
  }
)

/**
 * Turn a model profile on or off.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const enableModel = Store.defineAction(
  "intelligence.enableModel",
  (world: World, name: string, enabled: boolean) =>
    world.intelligence.profiles.some((item) => item.name === name)
      ? Store.change(update(world, {
        profiles: world.intelligence.profiles.map((item) => item.name === name ? { ...item, enabled } : item)
      }))
      : Result.fail(new Missing({}))
)

/**
 * Move an app's role from its previous profile to another, or clear it. A stale `previous` conflicts.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const assignRole = Store.defineAction(
  "intelligence.assignRole",
  (world: World, assignment: typeof Assignment.Type): Outcome<Missing | Conflict> => {
    const { app, role, previous, profile, ...options } = assignment
    const holder = world.intelligence.profiles.find((item) =>
      item.roles?.some((grant) => grant.app === app && grant.role === role)
    )
    if ((holder?.name ?? null) !== previous) return Result.fail(new Conflict({}))
    if (profile !== null && !world.intelligence.profiles.some((item) => item.name === profile)) {
      return Result.fail(new Missing({}))
    }

    return Store.change(update(world, {
      profiles: world.intelligence.profiles.map((item) => {
        const roles = (item.roles ?? []).filter((grant) => grant.app !== app || grant.role !== role)

        return item.name === profile
          ? { ...item, roles: [...roles, { app, role, ...options }] }
          : item.roles
          ? { ...item, roles }
          : item
      })
    }))
  }
)

/**
 * Publish a skill, prompt or instructions. A stale revision conflicts; the published one is the next revision.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const publishInstruction = Store.defineAction(
  "intelligence.publishInstruction",
  (world: World, instruction: typeof Instruction.Type) => {
    const current = world.intelligence.instructions.find((item) =>
      item.kind === instruction.kind && item.name === instruction.name
    )
    if (current && current.revision !== instruction.revision) return Result.fail(new Conflict({}))

    const published = { ...instruction, revision: instruction.revision + (current ? 1 : 0) }

    return Store.change(update(world, {
      instructions: [published, ...world.intelligence.instructions.filter((item) => item !== current)]
    }))
  }
)

/**
 * Save a memory under `id`. One the owner wrote is confirmed at once.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const rememberMemory = Store.defineAction(
  "intelligence.remember",
  (world: World, id: string, memory: typeof Memory.Type) =>
    Store.change(update(world, {
      memories: [
        { ...memory, id, revision: memory.revision + 1, confirmed: !memory.inferred },
        ...world.intelligence.memories.filter((item) => item.id !== id)
      ]
    }))
)

/**
 * Confirm, pin, unpin or delete a memory at the revision the owner read.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const changeMemory = Store.defineAction(
  "intelligence.changeMemory",
  (
    world: World,
    id: string,
    revision: number,
    action: "confirm" | "delete" | "pin" | "unpin"
  ): Outcome<Missing | Conflict> => {
    const memory = world.intelligence.memories.find((item) => item.id === id)
    if (!memory) return Result.fail(new Missing({}))
    if (memory.revision !== revision) return Result.fail(new Conflict({}))

    const changed = action === "confirm"
      ? { ...memory, confirmed: true }
      : { ...memory, pinned: action === "pin" }

    return Store.change(update(world, {
      memories: action === "delete"
        ? world.intelligence.memories.filter((item) => item.id !== id)
        : world.intelligence.memories.map((item) =>
          item.id === id ? { ...changed, revision: memory.revision + 1 } : item
        )
    }))
  }
)

/**
 * Every intelligence action, with the spend, agent and MCP ones.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const intelligenceActions: ReadonlyArray<Store.AnyAction<World>> = [
  connectProvider,
  disconnectProvider,
  changeProvider,
  failProvider,
  testProvider,
  saveProfile,
  enableModel,
  assignRole,
  publishInstruction,
  rememberMemory,
  changeMemory,
  ...spendActions,
  ...agentActions
]
