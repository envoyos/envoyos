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
  icon: Schema.optionalKey(Schema.String),
  logo: Schema.optionalKey(Schema.String),
  logoDark: Schema.optionalKey(Schema.String),
  accent: Schema.optionalKey(Schema.String),
  themeColor: Schema.optionalKey(Schema.String),
  backgroundColor: Schema.optionalKey(Schema.String),
  title: Schema.optionalKey(Schema.String),
  description: Schema.optionalKey(Schema.String),
  seoTitle: Schema.optionalKey(Schema.String),
  seoDescription: Schema.optionalKey(Schema.String),
  seoImage: Schema.optionalKey(Schema.String),
  seoImageAlt: Schema.optionalKey(Schema.String)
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
  wallpaper: Schema.optionalKey(Schema.Literals(["lake", "still", "garden", "orbit", "horizon"])),
  wallpaperMode: Schema.optionalKey(Schema.Literals(["fixed", "daily", "adaptive"])),
  wallpaperMotion: Schema.optionalKey(Schema.Boolean),
  dockPosition: Schema.optionalKey(Schema.Literals(["bottom", "left", "right"])),
  dockAutoHide: Schema.optionalKey(Schema.Boolean),
  iconSize: Schema.optionalKey(Schema.Literals(["small", "medium", "large"])),
  shortcuts: Schema.optionalKey(Schema.Boolean),
  widgets: Schema.optionalKey(Schema.Boolean),
  sidebar: Schema.optionalKey(Schema.Literals(["open", "closed"])),
  timeRange: Schema.optionalKey(Schema.Literals(["5m", "15m", "1h", "6h", "24h"])),
  logLevel: Schema.optionalKey(Schema.Literals(["all", "info", "warning", "error"])),
  invitationHint: Schema.optionalKey(Schema.Boolean),
  textPreviewBytes: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 1048576 }))),
  shareRequestTimeoutMs: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 1000, maximum: 120000 }))),
  sharePreviewTimeoutMs: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 1000, maximum: 120000 })))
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
  defaultApp: Schema.optionalKey(Schema.String),
  defaults: Schema.optionalKey(BrowserDefaults),
  docs: Schema.optionalKey(Schema.String),
  support: Schema.optionalKey(Schema.String),
  privacy: Schema.optionalKey(Schema.String),
  terms: Schema.optionalKey(Schema.String),
  contact: Schema.optionalKey(Schema.String),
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
