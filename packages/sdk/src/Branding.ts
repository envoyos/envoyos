/**
 * Public deployment identity. Only fields declared here may reach a document or browser.
 * @stability unstable
 * @since 0.0.1
 */
import * as Schema from "effect/Schema"

/**
 * Display information and public origin for one enabled application.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const Brand = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  shortName: Schema.String,
  origin: Schema.String,
  icon: Schema.optional(Schema.String),
  logo: Schema.optional(Schema.String),
  logoDark: Schema.optional(Schema.String),
  accent: Schema.optional(Schema.String),
  themeColor: Schema.optional(Schema.String),
  backgroundColor: Schema.optional(Schema.String),
  title: Schema.optional(Schema.String),
  description: Schema.optional(Schema.String),
  seoTitle: Schema.optional(Schema.String),
  seoDescription: Schema.optional(Schema.String),
  seoImage: Schema.optional(Schema.String),
  seoImageAlt: Schema.optional(Schema.String)
})

/**
 * Decoded public brand.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Brand = typeof Brand.Type

/**
 * Public configuration of an installation.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const Branding = Schema.Struct({
  domain: Schema.String,
  name: Schema.String,
  locale: Schema.String,
  timeZone: Schema.String,
  theme: Schema.Literals(["light", "dark", "system"]),
  customName: Schema.Boolean,
  developerTools: Schema.Boolean,
  defaultApp: Schema.optional(Schema.String),
  docs: Schema.optional(Schema.String),
  support: Schema.optional(Schema.String),
  privacy: Schema.optional(Schema.String),
  terms: Schema.optional(Schema.String),
  contact: Schema.optional(Schema.String),
  origins: Schema.Struct({
    home: Schema.String,
    account: Schema.String,
    console: Schema.String,
    api: Schema.String,
    share: Schema.String,
    mcp: Schema.String
  }),
  apps: Schema.Record(Schema.String, Brand)
})

/**
 * Decoded public branding.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Branding = typeof Branding.Type
