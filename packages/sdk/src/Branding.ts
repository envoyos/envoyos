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
 * Browser-visible defaults for built-in surfaces. Personal preferences and explicit URLs take precedence.
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const BrowserDefaults = Schema.Struct({
  wallpaper: Schema.optional(Schema.Literals(["still", "garden", "orbit", "horizon"])),
  wallpaperMode: Schema.optional(Schema.Literals(["fixed", "daily", "adaptive"])),
  wallpaperMotion: Schema.optional(Schema.Boolean),
  dockPosition: Schema.optional(Schema.Literals(["bottom", "left", "right"])),
  dockAutoHide: Schema.optional(Schema.Boolean),
  iconSize: Schema.optional(Schema.Literals(["small", "medium", "large"])),
  shortcuts: Schema.optional(Schema.Boolean),
  widgets: Schema.optional(Schema.Boolean),
  sidebar: Schema.optional(Schema.Literals(["open", "closed"])),
  timeRange: Schema.optional(Schema.Literals(["5m", "15m", "1h", "6h", "24h"])),
  logLevel: Schema.optional(Schema.Literals(["all", "info", "warning", "error"])),
  invitationHint: Schema.optional(Schema.Boolean),
  textPreviewBytes: Schema.optional(Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 1048576 }))),
  shareRequestTimeoutMs: Schema.optional(Schema.Int.check(Schema.isBetween({ minimum: 1000, maximum: 120000 }))),
  sharePreviewTimeoutMs: Schema.optional(Schema.Int.check(Schema.isBetween({ minimum: 1000, maximum: 120000 })))
})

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
  passkeys: Schema.Boolean,
  defaultApp: Schema.optional(Schema.String),
  defaults: Schema.optional(BrowserDefaults),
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
    mcp: Schema.String,
    uikit: Schema.String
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

/**
 * Request a raster size for local artwork. Leave remote and owner image URLs intact.
 * @category configuration
 * @stability unstable
 * @since 0.0.1
 */
export function brandImageAt(icon: string, size: 32 | 180 | 192 | 512) {
  if (!icon.startsWith("/public/branding/")) return icon
  const url = new URL(icon, "https://localhost")
  url.searchParams.set("size", String(size))
  return url.pathname + url.search
}
