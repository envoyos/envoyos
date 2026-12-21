/**
 * The image codec shared by uploads, branding, profiles and shared documents.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, Schema } from "effect"

/**
 * Sharp rejected an image: it could not read the input, or could not produce the requested output.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class ImageError extends Schema.TaggedError<ImageError>()("ImageError", {
  reason: Schema.Literals(["Decode", "Encode"]),
  cause: Schema.Defect()
}) {}

/**
 * Loads sharp on the first image operation, so a process that never decodes an image never loads its native binding.
 *
 * @stability unstable
 * @category resource management
 * @since 0.0.1
 */
export const sharp = Effect.map(Effect.promise(() => import("sharp")), (module) => module.default)
