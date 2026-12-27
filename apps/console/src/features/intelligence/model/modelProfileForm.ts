/**
 * The model profile dialog's values and the rules that turn them into a profile.
 * @stability unstable
 * @since 0.0.1
 */
import { EmbeddingDimension, Mode, Privacy, Profile, type Provider, supports } from "@envoyos/protocol/ai/Profiles"
import { Schema, SchemaGetter, Struct } from "effect"

const wholeNumber = (label: string) =>
  Schema.String.check(
    Schema.makeFilter((text) => /^[1-9][0-9]*$/.test(text.trim()) || "Enter " + label + " as a whole number above 0.")
  )

/**
 * What the dialog's inputs hold. Numbers stay text until they decode.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ModelProfileValues = Schema.Struct({
  name: Schema.String.check(Schema.makeFilter((text) => text.trim() !== "" || "Enter a profile name.")),
  model: Schema.String.check(Schema.makeFilter((text) => text.trim() !== "" || "Choose a model.")),
  context: wholeNumber("the context"),
  maxTokens: wholeNumber("the maximum output"),
  concurrency: wholeNumber("the concurrency"),
  modes: Schema.Array(Mode),
  privacy: Schema.Array(Privacy),
  streaming: Schema.Boolean,
  tools: Schema.Boolean,
  enabled: Schema.Boolean,
  dimension: Schema.String
})

/**
 * What the form cannot choose: the provider and connection the picker resolved, and the saved profile it edits.
 * `connection`, `integration` and `pricing` replace the saved profile's values: one left `undefined` is dropped, so a
 * profile moved to another model or provider never keeps the old rate or route. `rated` says the provider publishes a verified rate for the model, which an enabled profile needs.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ModelProfileContext {
  readonly current: typeof Profile.Type | undefined
  readonly provider: typeof Provider.Type
  readonly connection: string | undefined
  readonly integration: string | undefined
  readonly pricing: typeof Profile.Type["pricing"]
  readonly rated: boolean
}

const decodeDimension = Schema.decodeUnknownOption(Schema.NumberFromString.pipe(Schema.decodeTo(EmbeddingDimension)))

/**
 * Decode the dialog's values to the `profile` the API takes. Each issue sits on the field it names.
 *
 * ```ts
 * import { Schema } from "effect"
 * import { modelProfileForm } from "./features/intelligence/model/modelProfileForm.ts"
 *
 * const form = modelProfileForm({
 *   current: undefined,
 *   provider: "ollama",
 *   connection: undefined,
 *   integration: undefined,
 *   pricing: undefined,
 *   rated: true
 * })
 * Schema.decodeUnknownSync(form)({
 *   name: "local",
 *   model: "llama3.2",
 *   context: "8192",
 *   maxTokens: "1024",
 *   concurrency: "2",
 *   modes: ["text"],
 *   privacy: ["internal"],
 *   streaming: true,
 *   tools: false,
 *   enabled: true,
 *   dimension: ""
 * }).maxTokens // 1024
 * ```
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const modelProfileForm = (context: ModelProfileContext) =>
  ModelProfileValues.check(
    Schema.makeFilter((values) => values.modes.length > 0 || { path: ["modes"], issue: "Choose a capability." }),
    Schema.makeFilter((values) =>
      values.privacy.length > 0 || { path: ["privacy"], issue: "Choose at least one input class." }
    ),
    Schema.makeFilter((values) =>
      Number(values.maxTokens) <= Number(values.context) ||
      { path: ["maxTokens"], issue: "Keep the maximum output within the context." }
    ),
    Schema.makeFilter((values) =>
      !values.modes.includes("embedding") || values.dimension !== "" ||
      { path: ["dimension"], issue: "Choose the vector size the model returns." }
    ),
    Schema.makeFilter((values) =>
      !values.enabled || context.rated ||
      { path: ["enabled"], issue: "This model has no verified rate. Save it disabled or choose a catalog model." }
    )
  ).pipe(
    Schema.decodeTo(Profile, {
      decode: SchemaGetter.transform((values) => {
        const dimension = values.modes.includes("embedding") ? decodeDimension(values.dimension) : undefined

        return {
          ...context.current &&
            Struct.omit(context.current, ["connection", "integration", "pricing", "dimension"]),
          name: values.name.trim(),
          model: values.model.trim(),
          provider: context.provider,
          apps: context.current?.apps ?? [],
          aliases: context.current?.aliases ?? [],
          modes: values.modes,
          privacy: values.privacy,
          streaming: values.streaming,
          tools: values.tools,
          enabled: values.enabled,
          context: Number(values.context),
          maxTokens: Number(values.maxTokens),
          concurrency: Number(values.concurrency),
          timeoutMs: context.current?.timeoutMs ?? 120000,
          ...context.connection !== undefined && { connection: context.connection },
          ...context.integration !== undefined && { integration: context.integration },
          ...context.pricing !== undefined && { pricing: context.pricing },
          ...dimension?._tag === "Some" && { dimension: dimension.value }
        }
      }),
      encode: SchemaGetter.transform((saved) => ({
        name: saved.name,
        model: saved.model,
        context: String(saved.context),
        maxTokens: String(saved.maxTokens),
        concurrency: String(saved.concurrency ?? 2),
        modes: saved.modes,
        privacy: saved.privacy,
        streaming: saved.streaming,
        tools: saved.tools ?? false,
        enabled: saved.enabled,
        dimension: saved.dimension === undefined ? "" : String(saved.dimension)
      }))
    })
  ).check(
    Schema.makeFilter((saved) =>
      !saved.roles?.some((item) => !item.derived && !supports(saved, item.app, item.role)) ||
      {
        path: ["modes"],
        issue: "This configuration doesn’t support all assigned roles. Reassign them before changing capabilities."
      }
    )
  )
