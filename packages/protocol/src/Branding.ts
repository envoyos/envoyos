/**
 * Public deployment identity. Only fields declared here may reach a document or browser.
 * @stability unstable
 * @since 0.0.1
 */
import { type Brand, type Branding, BrowserDefaults } from "@envoyos/sdk/Branding"
import * as Schema from "effect/Schema"
import { applicationId } from "./Identifiers.ts"

export type { Brand, Branding }

const browserSettings = {
  HOME_DEFAULT_WALLPAPER: "wallpaper",
  HOME_DEFAULT_WALLPAPER_MODE: "wallpaperMode",
  HOME_DEFAULT_WALLPAPER_MOTION: "wallpaperMotion",
  HOME_DEFAULT_DOCK_POSITION: "dockPosition",
  HOME_DEFAULT_DOCK_AUTO_HIDE: "dockAutoHide",
  HOME_DEFAULT_ICON_SIZE: "iconSize",
  HOME_DEFAULT_SHORTCUTS: "shortcuts",
  HOME_DEFAULT_WIDGETS: "widgets",
  CONSOLE_DEFAULT_SIDEBAR: "sidebar",
  CONSOLE_DEFAULT_TIME_RANGE: "timeRange",
  CONSOLE_DEFAULT_LOG_LEVEL: "logLevel",
  SHARE_INVITATION_HINT: "invitationHint",
  SHARE_TEXT_PREVIEW_BYTES: "textPreviewBytes",
  SHARE_REQUEST_TIMEOUT_MS: "shareRequestTimeoutMs",
  SHARE_PREVIEW_TIMEOUT_MS: "sharePreviewTimeoutMs"
} as const satisfies Record<string, keyof typeof BrowserDefaults.Type>

const builtins = { home: "Home", auth: "Account", console: "Console", share: "Share" }
const fields = [
  "NAME",
  "SHORT_NAME",
  "DESCRIPTION",
  "LOGO",
  "LOGO_DARK",
  "ICON",
  "ACCENT",
  "THEME_COLOR",
  "BACKGROUND_COLOR",
  "SEO_TITLE",
  "SEO_DESCRIPTION",
  "SEO_IMAGE",
  "SEO_IMAGE_ALT"
]
const prefix = (id: string) => id.toUpperCase().replaceAll("-", "_")

// Branding fields are exact optional, so an unset value must be absent rather than undefined.
const present = <A extends Record<string, string | undefined>>(values: A) => {
  const result: { -readonly [K in keyof A]?: NonNullable<A[K]> } = {}

  for (const key in values) {
    const value = values[key]
    if (value !== undefined && value !== null) result[key] = value
  }

  return result
}

/**
 * List the public environment fields supported by a release.
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export function brandingKeys(): ReadonlyArray<string> {
  return [
    "OS_DOMAIN",
    "OS_HOME_SUBDOMAIN",
    "OS_DEFAULT_LOCALE",
    "OS_DEFAULT_TIMEZONE",
    "OS_DEFAULT_THEME",
    "OS_SUPPORT_URL",
    "OS_DOCUMENTATION_URL",
    "OS_PRIVACY_URL",
    "OS_TERMS_URL",
    "OS_CONTACT_EMAIL",
    "HOME_DEFAULT_APP",
    ...Object.keys(browserSettings),
    "OS_DEVELOPER_TOOLS",
    "OS_PASSKEYS",
    "AUTH_PASSKEY_NAME",
    ...["os", ...Object.keys(builtins)].flatMap((id) => fields.map((field) => prefix(id) + "_" + field)),
    ...Object.keys(builtins).map((id) => prefix(id) + "_TITLE")
  ]
}

type Values = Readonly<Record<string, string>>

/**
 * Validate deployment settings and expose only browser-safe values.
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export function resolveBranding(values: Values, suffix = ""): Branding {
  const text = (key: string) => {
    const value = values[key]?.trim()
    if (!value) return undefined
    if (value.length > 512 || /\p{Cc}/u.test(value)) throw new Error("Invalid " + key)
    return value
  }
  const domain = text("OS_DOMAIN") ?? "os.localhost"
  const host = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/
  if (domain.length > 245 || !domain.split(".").every((label) => host.test(label))) throw new Error("Invalid OS_DOMAIN")
  const origin = (sub: string) => "https://" + (sub ? sub + "." : "") + domain + suffix
  const subdomain = text("OS_HOME_SUBDOMAIN") ?? ""
  if (subdomain && subdomain !== "home") throw new Error("Invalid OS_HOME_SUBDOMAIN")
  const origins = {
    home: origin(subdomain),
    account: origin(subdomain) + "/auth",
    console: origin("console"),
    api: origin("api"),
    share: origin("share"),
    mcp: origin("mcp"),
    uikit: origin("ui")
  }
  const revisions = values.OS_ASSET_REVISION ?? ""
  const url = (key: string, asset = false) => {
    const value = text(key)
    if (!value) return undefined
    if (asset && /^\/branding\/(?:[a-zA-Z0-9_-]+\/)*[\w-]+\.(png|webp|jpe?g|svg)$/.test(value)) {
      const revision = revisions.startsWith("/branding/") ?
        revisions.split(",").find((entry) => entry.startsWith(value + ":"))?.split(":")[1] :
        revisions
      return "/public" + value + (revision ? "?v=" + encodeURIComponent(revision) : "")
    }
    const parsed = URL.parse(value)
    if (!parsed || parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.search || parsed.hash) {
      throw new Error("Invalid " + key)
    }
    return parsed.href
  }
  const color = (key: string) => {
    const value = text(key)
    if (value && !/^#[a-f0-9]{6}$/i.test(value)) throw new Error("Expected #RRGGBB for " + key)
    return value
  }
  const theme = text("OS_DEFAULT_THEME") ?? "system"
  if (theme !== "light" && theme !== "dark" && theme !== "system") throw new Error("Invalid OS_DEFAULT_THEME")
  const locale = text("OS_DEFAULT_LOCALE") ?? "en"
  const timeZone = text("OS_DEFAULT_TIMEZONE") ?? "UTC"
  Intl.DateTimeFormat(locale, { timeZone }).resolvedOptions()
  const name = text("OS_NAME") ?? "Workspace"
  const contact = text("OS_CONTACT_EMAIL")
  if (contact && !/^[\w.+-]+@[a-z0-9.-]+$/i.test(contact)) throw new Error("Invalid OS_CONTACT_EMAIL")
  const dev = text("OS_DEVELOPER_TOOLS") ?? "false"
  if (!["true", "false"].includes(dev)) throw new Error("Invalid OS_DEVELOPER_TOOLS")
  const passkeys = text("OS_PASSKEYS") ?? "on"
  if (passkeys !== "on" && passkeys !== "off") throw new Error("Invalid OS_PASSKEYS")
  const defaultApp = text("HOME_DEFAULT_APP")
  if (defaultApp && defaultApp !== "console") Schema.decodeUnknownSync(applicationId)(defaultApp)
  const defaults: Record<string, unknown> = {}

  for (const [key, field] of Object.entries(browserSettings)) {
    const raw = text(key)
    if (raw === undefined) continue

    const value = raw === "true" || raw === "false" ? raw === "true" : /^\d+$/.test(raw) ? Number(raw) : raw
    if (!Schema.is(BrowserDefaults.fields[field])(value)) throw new Error("Invalid " + key)
    defaults[field] = value
  }

  const apps: Record<string, Brand> = {}
  const add = (id: string, label: string, address: string) => {
    const key = prefix(id) + "_"
    const display = text(key + "NAME") ?? label
    const fallback = (field: string, read = text) => read(key + field) ?? read("OS_" + field)
    const image = (field: string) => fallback(field, (k) => url(k, true))
    const optional = {
      title: text(key + "TITLE"),
      description: text(key + "DESCRIPTION") ?? (id === "home" ? text("OS_DESCRIPTION") : undefined),
      icon: image("ICON"),
      logo: image("LOGO"),
      logoDark: image("LOGO_DARK"),
      accent: fallback("ACCENT", color),
      themeColor: fallback("THEME_COLOR", color),
      backgroundColor: fallback("BACKGROUND_COLOR", color),
      seoTitle: text(key + "SEO_TITLE") ?? (id === "home" ? text("OS_SEO_TITLE") : undefined),
      seoDescription: text(key + "SEO_DESCRIPTION") ?? (id === "home" ? text("OS_SEO_DESCRIPTION") : undefined),
      seoImage: image("SEO_IMAGE"),
      seoImageAlt: fallback("SEO_IMAGE_ALT")
    }

    apps[id] = {
      id,
      name: display,
      shortName: text(key + "SHORT_NAME") ?? (id === "home" ? text("OS_SHORT_NAME") : undefined) ?? display,
      origin: address,
      ...present(optional)
    }
  }
  add("home", builtins.home, origins.home)
  add("auth", builtins.auth, origins.account)
  add("console", builtins.console, origins.console)
  add("share", builtins.share, origins.share)
  return {
    domain,
    name,
    locale,
    timeZone,
    theme,
    apps,
    origins,
    ...present({
      contact,
      defaultApp,
      docs: url("OS_DOCUMENTATION_URL"),
      support: url("OS_SUPPORT_URL"),
      privacy: url("OS_PRIVACY_URL"),
      terms: url("OS_TERMS_URL")
    }),
    ...(Object.keys(defaults).length ? { defaults: Schema.decodeUnknownSync(BrowserDefaults)(defaults) } : {}),
    customName: Boolean(text("OS_NAME")),
    developerTools: dev === "true",
    passkeys: passkeys === "on"
  }
}
