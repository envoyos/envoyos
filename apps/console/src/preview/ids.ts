/**
 * Stable record ids for generated preview rows. The same kind and index always give the same UUID, so a reload, a
 * replayed action and every page name the same record.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The kinds of generated record, one per id space. Add a kind rather than reuse one, so two kinds never share an id.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const idKinds = {
  app: 1,
  guest: 2,
  provider: 3,
  run: 4,
  notification: 5,
  // Domain A: platform, settings and overview
  machine: 16,
  receipt: 17,
  channel: 18,
  operation: 19
} as const

/**
 * A version 4 UUID for the `index`th record of `kind`, for example
 * `previewId("run", 12)` is `00000004-0000-4000-8000-00000000000c`.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const previewId = (kind: keyof typeof idKinds, index: number) =>
  idKinds[kind].toString(16).padStart(8, "0") + "-0000-4000-8000-" + index.toString(16).padStart(12, "0")
