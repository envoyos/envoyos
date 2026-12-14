/**
 * Public deployment identity. Only fields declared here may reach a document or browser.
 * @stability unstable
 * @since 0.0.1
 */
import * as Schema from "effect/Schema"
import { applicationId, reserved } from "./Identifiers.ts"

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

/**
 * List the public environment fields supported by a release.
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export function brandingKeys(ids: ReadonlyArray<string>): ReadonlyArray<string> {
  return [
    "OS_DOMAIN",
    "OS_APPS",
    "OS_DEFAULT_LOCALE",
    "OS_DEFAULT_TIMEZONE",
    "OS_DEFAULT_THEME",
    "OS_SUPPORT_URL",
    "OS_DOCUMENTATION_URL",
    "OS_PRIVACY_URL",
    "OS_TERMS_URL",
    "OS_CONTACT_EMAIL",
    "HOME_DEFAULT_APP",
    "OS_DEVELOPER_TOOLS",
    "AUTH_PASSKEY_NAME",
    ...["os", ...Object.keys(builtins), ...ids].flatMap((id) => fields.map((field) => prefix(id) + "_" + field)),
    ...Object.keys(builtins).map((id) => prefix(id) + "_TITLE"),
    ...ids.map((id) => prefix(id) + "_SUBDOMAIN")
  ]
}

/**
 * Display information and public origin for one enabled application.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Brand {
  id: string
  name: string
  shortName: string
  origin: string
  icon?: string | undefined
  logo?: string | undefined
  logoDark?: string | undefined
  accent?: string | undefined
  themeColor?: string | undefined
  backgroundColor?: string | undefined
  title?: string | undefined
  description?: string | undefined
  seoTitle?: string | undefined
  seoDescription?: string | undefined
  seoImage?: string | undefined
  seoImageAlt?: string | undefined
}

/**
 * Public configuration of an installation.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Branding {
  domain: string
  name: string
  locale: string
  timeZone: string
  theme: "light" | "dark" | "system"
  customName: boolean
  developerTools: boolean
  defaultApp?: string | undefined
  docs?: string | undefined
  support?: string | undefined
  privacy?: string | undefined
  terms?: string | undefined
  contact?: string | undefined
  origins: Record<"home" | "account" | "console" | "api" | "share" | "mcp", string>
  apps: Record<string, Brand>
}

type Product = { readonly id: string; readonly name: string }
type Values = Readonly<Record<string, string>>

/**
 * Validate deployment settings and expose only browser-safe values.
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export function resolveBranding(values: Values, products: ReadonlyArray<Product>, suffix = ""): Branding {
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
  const origins = {
    home: origin(""),
    account: origin("") + "/auth",
    console: origin("console"),
    api: origin("api"),
    share: origin("share"),
    mcp: origin("mcp")
  }
  const url = (key: string, asset = false) => {
    const value = text(key)
    if (!value) return undefined
    if (asset && /^\/branding\/(?:[a-zA-Z0-9_-]+\/)*[\w-]+\.(png|webp|jpe?g|svg)$/.test(value)) {
      return "/public" + value + (values.OS_ASSET_REVISION ? "?v=" + encodeURIComponent(values.OS_ASSET_REVISION) : "")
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
  for (const product of products) Schema.decodeUnknownSync(applicationId)(product.id)

  const selected = values.OS_APPS?.split(",").map((id) => id.trim()).filter(Boolean) ?? products.map((p) => p.id)
  if (new Set(selected).size !== selected.length || selected.some((id) => !products.some((p) => p.id === id))) {
    throw new Error("Duplicate or unknown OS_APPS entry")
  }
  const defaultApp = text("HOME_DEFAULT_APP")
  if (defaultApp && !selected.includes(defaultApp)) throw new Error("HOME_DEFAULT_APP must be enabled")
  const hosts = new Set<string>(reserved)
  const apps: Record<string, Brand> = {}
  const add = (id: string, label: string, address: string, core: boolean) => {
    const key = prefix(id) + "_"
    const display = text(key + "NAME") ?? label
    const fallback = (field: string, read = text) => read(key + field) ?? (core ? read("OS_" + field) : undefined)
    const image = (field: string) => fallback(field, (k) => url(k, true))
    apps[id] = {
      id,
      name: display,
      shortName: text(key + "SHORT_NAME") ?? (id === "home" ? text("OS_SHORT_NAME") : undefined) ?? display,
      origin: address,
      title: core ? text(key + "TITLE") : undefined,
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
  }
  add("home", builtins.home, origins.home, true)
  add("auth", builtins.auth, origins.account, true)
  add("console", builtins.console, origins.console, true)
  add("share", builtins.share, origins.share, true)
  for (const { id, name } of products) {
    if (!selected.includes(id)) continue
    const sub = text(prefix(id) + "_SUBDOMAIN") ?? id
    if (!host.test(sub) || hosts.has(sub) || sub.length + domain.length > 252 || Object.hasOwn(apps, id)) {
      throw new Error("Invalid or duplicate subdomain for " + id)
    }
    hosts.add(sub)
    add(id, name, origin(sub), false)
  }
  return {
    domain,
    name,
    locale,
    timeZone,
    theme,
    apps,
    origins,
    contact,
    defaultApp,
    customName: Boolean(text("OS_NAME")),
    developerTools: dev === "true",
    docs: url("OS_DOCUMENTATION_URL"),
    support: url("OS_SUPPORT_URL"),
    privacy: url("OS_PRIVACY_URL"),
    terms: url("OS_TERMS_URL")
  }
}

/**
 * Read the installation embedded by the renderer, if present.
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export function browserBranding(): Branding | undefined {
  if (typeof document === "undefined") return undefined
  const json = document.getElementById("os-installation")?.textContent
  return json ? JSON.parse(json) as Branding : undefined
}
