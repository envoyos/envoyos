/**
 * Tab-local search embedding models: building, coverage, one failed document and activation.
 * @stability unstable
 * @since 0.0.1
 */
import type { SearchModel } from "@envoyos/api/Workspace"
import { profile } from "@envoyos/protocol/ai/Profiles"
import { Conflict, Invalid } from "@envoyos/sdk/Errors"
import { Effect, Schema } from "effect"
import { Atom } from "effect/reactivity"

import { followBuild, type SearchModelSource } from "../../features/data/atoms/searchModels.ts"
import type { DisplayRecord } from "../../lib/displayRecord.ts"

type Model = typeof SearchModel.Type

const documents = 1496
// Each read of the models embeds this many queued documents, so the screen's polling drives the build.
const pass = 500
const failure = { app: "drive", kind: "file", id: "scan-0042.pdf", reason: "The document has no text to embed." }

function active(now: number): Model {
  return {
    key: "ollama/all-minilm/384",
    state: "active",
    profile: "search-small",
    provider: "ollama",
    model: "all-minilm",
    dimension: 384,
    privacy: "confidential",
    created: now - 9 * 86400000,
    activated: now - 8 * 86400000,
    documents,
    covered: documents,
    pending: 0,
    failed: 0,
    failures: []
  }
}

/**
 * Simulate the search model lifecycle without a request. Adding reads the profile assigned to "Search embeddings" in
 * this tab's model fixtures, so changing the assignment in AI access changes the model that builds.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export function searchPreview(
  scenario: string,
  assigned: () => ReadonlyArray<DisplayRecord>
): SearchModelSource {
  const now = Date.now()
  let models: ReadonlyArray<Model> = scenario === "empty" ? [] : [active(now)]

  const build = (model: Model): Model => {
    if (model.state !== "building" || !model.pending) return model

    const embedded = Math.min(pass, model.pending)
    const pending = model.pending - embedded
    // The last document of the build fails five times and stays out of coverage.
    const failed = pending ? 0 : 1

    return {
      ...model,
      pending,
      covered: model.covered + embedded - failed,
      failed,
      failures: failed ? [failure] : []
    }
  }

  const read = Atom.make(() => {
    if (scenario === "loading") return Effect.never
    if (scenario === "error" || scenario === "offline") return Effect.fail(scenario)

    models = models.map(build)
    return Effect.succeed(models).pipe(Effect.delay(300))
  }).pipe(followBuild)

  return {
    models: read,
    add: Atom.fn<Model["privacy"]>()((privacy, get) =>
      Effect.suspend((): Effect.Effect<ReadonlyArray<Model>, Conflict | Invalid> => {
        if (models.some((model) => model.state === "building")) return Effect.fail(new Conflict({}))

        const bound = assigned().filter(Schema.is(profile)).find((item) =>
          item.enabled && item.dimension !== undefined && item.privacy.includes(privacy) &&
          item.roles?.some((role) => role.app === "system" && role.role === "search-embedding")
        )
        if (!bound?.dimension) return Effect.fail(new Invalid({}))

        const key = bound.provider + "/" + bound.model + "/" + bound.dimension
        if (models.some((model) => model.key === key)) return Effect.fail(new Conflict({}))

        models = [{
          key,
          state: "building",
          profile: bound.name,
          provider: bound.provider,
          model: bound.model,
          dimension: bound.dimension,
          privacy,
          created: Date.now(),
          activated: null,
          documents,
          covered: 0,
          pending: documents,
          failed: 0,
          failures: []
        }, ...models]
        return Effect.succeed(models)
      }).pipe(Effect.delay(300), Effect.tap(() => Effect.sync(() => get.refresh(read))))
    ).pipe(Atom.setIdleTTL(0)),
    activate: Atom.fn<string>()((key, get) =>
      Effect.suspend(() => {
        const next = models.find((model) => model.key === key)
        if (!next || next.state !== "building" || next.pending) return Effect.fail(new Conflict({}))

        const at = Date.now()
        models = models.flatMap((model): ReadonlyArray<Model> =>
          model.key === key
            ? [{ ...model, state: "active", activated: at }]
            : model.state === "active"
            ? [{ ...model, state: "retiring" }]
            : model.state === "retiring"
            ? []
            : [model]
        )
        return Effect.succeed(models)
      }).pipe(Effect.delay(300), Effect.tap(() => Effect.sync(() => get.refresh(read))))
    ).pipe(Atom.setIdleTTL(0))
  }
}
