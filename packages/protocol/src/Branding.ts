/**
 * Public deployment identity. Only fields declared here may reach a document or browser.
 * @stability unstable
 * @since 0.0.1
 */
import { type Brand, type Branding, BrowserDefaults } from "@envoyos/sdk/Branding"
import * as Result from "effect/Result"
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
 * A deployment setting does not pass validation. `key` names the environment field and never echoes its value.
 * `reason` names the expected format: plain `Text`, a `Domain`, a `Subdomain`, an `Https` URL, a `Color` in
 * `#RRGGBB`, one of a fixed set of `Choice`s, an `Email`, a `Locale` with its time zone, an `Application` ID, or a
 * browser `Default`.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class BrandingError extends Schema.TaggedError<BrandingError>("@envoyos/protocol/Branding/BrandingError")(
  "BrandingError",
  {
    key: Schema.String,
    reason: Schema.Literals([
      "Text",
      "Domain",
      "Subdomain",
      "Https",
      "Color",
      "Choice",
      "Email",
      "Locale",
      "Application",
      "Default"
    ])
  }
) {
  override get message() {
    return this.reason === "Color" ? "Expected #RRGGBB for " + this.key : "Invalid " + this.key
  }
}

// Each field already passed its own schema, so only a schema change can make this fail.
const decodeDefaults = (defaults: Record<string, unknown>) =>
  Schema.decodeUnknownResult(BrowserDefaults)(defaults).pipe(
    Result.mapError(() => new BrandingError({ key: "HOME_DEFAULT", reason: "Default" }))
  )

const host = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/

/**
 * Validate deployment settings and expose only browser-safe values. Fails with `BrandingError` on the first setting
 * that does not validate.
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export function resolveBranding(values: Values, suffix = ""): Result.Result<Branding, BrandingError> {
  return Result.gen(function*() {
    const invalid = (key: string, reason: BrandingError["reason"]) => Result.fail(new BrandingError({ key, reason }))
    const text = (key: string): Result.Result<string | undefined, BrandingError> => {
      const value = values[key]?.trim()
      if (!value) return Result.succeed(undefined)
      if (value.length > 512 || /\p{Cc}/u.test(value)) return invalid(key, "Text")
      return Result.succeed(value)
    }

    const domain = (yield* text("OS_DOMAIN")) ?? "os.localhost"
    if (domain.length > 245 || !domain.split(".").every((label) => host.test(label))) {
      return yield* invalid("OS_DOMAIN", "Domain")
    }

    const origin = (sub: string) => "https://" + (sub ? sub + "." : "") + domain + suffix
    const subdomain = (yield* text("OS_HOME_SUBDOMAIN")) ?? ""
    if (subdomain && subdomain !== "home") return yield* invalid("OS_HOME_SUBDOMAIN", "Subdomain")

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
    const url = (key: string, asset = false) =>
      Result.gen(function*() {
        const value = yield* text(key)
        if (!value) return undefined
        if (asset && /^\/branding\/(?:[a-zA-Z0-9_-]+\/)*[\w-]+\.(png|webp|jpe?g|svg)$/.test(value)) {
          const revision = revisions.startsWith("/branding/") ?
            revisions.split(",").find((entry) => entry.startsWith(value + ":"))?.split(":")[1] :
            revisions
          return "/public" + value + (revision ? "?v=" + encodeURIComponent(revision) : "")
        }
        const parsed = URL.parse(value)
        if (
          !parsed || parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.search || parsed.hash
        ) {
          return yield* invalid(key, "Https")
        }
        return parsed.href
      })
    const color = (key: string) =>
      Result.gen(function*() {
        const value = yield* text(key)
        if (value && !/^#[a-f0-9]{6}$/i.test(value)) return yield* invalid(key, "Color")
        return value
      })

    const theme = (yield* text("OS_DEFAULT_THEME")) ?? "system"
    if (theme !== "light" && theme !== "dark" && theme !== "system") return yield* invalid("OS_DEFAULT_THEME", "Choice")

    const locale = (yield* text("OS_DEFAULT_LOCALE")) ?? "en"
    const timeZone = (yield* text("OS_DEFAULT_TIMEZONE")) ?? "UTC"
    yield* Result.try({
      try: () => Intl.DateTimeFormat(locale, { timeZone }).resolvedOptions(),
      catch: () => new BrandingError({ key: "OS_DEFAULT_TIMEZONE", reason: "Locale" })
    })

    const name = (yield* text("OS_NAME")) ?? "Workspace"
    const contact = yield* text("OS_CONTACT_EMAIL")
    if (contact && !/^[\w.+-]+@[a-z0-9.-]+$/i.test(contact)) return yield* invalid("OS_CONTACT_EMAIL", "Email")

    const dev = (yield* text("OS_DEVELOPER_TOOLS")) ?? "false"
    if (dev !== "true" && dev !== "false") return yield* invalid("OS_DEVELOPER_TOOLS", "Choice")

    const passkeys = (yield* text("OS_PASSKEYS")) ?? "on"
    if (passkeys !== "on" && passkeys !== "off") return yield* invalid("OS_PASSKEYS", "Choice")

    const defaultApp = yield* text("HOME_DEFAULT_APP")
    if (defaultApp && defaultApp !== "console" && !Schema.is(applicationId)(defaultApp)) {
      return yield* invalid("HOME_DEFAULT_APP", "Application")
    }

    const defaults: Record<string, unknown> = {}

    for (const [key, field] of Object.entries(browserSettings)) {
      const raw = yield* text(key)
      if (raw === undefined) continue

      const value = raw === "true" || raw === "false" ? raw === "true" : /^\d+$/.test(raw) ? Number(raw) : raw
      if (!Schema.is(BrowserDefaults.fields[field])(value)) return yield* invalid(key, "Default")
      defaults[field] = value
    }

    const apps: Record<string, Brand> = {}
    const add = (id: string, label: string, address: string) =>
      Result.gen(function*() {
        const key = prefix(id) + "_"
        const display = (yield* text(key + "NAME")) ?? label
        const home = id === "home"
        const fallback = (field: string, read = text) =>
          Result.gen(function*() {
            return (yield* read(key + field)) ?? (yield* read("OS_" + field))
          })
        const image = (field: string) => fallback(field, (k) => url(k, true))
        const optional = {
          title: yield* text(key + "TITLE"),
          description: (yield* text(key + "DESCRIPTION")) ?? (home ? yield* text("OS_DESCRIPTION") : undefined),
          icon: yield* image("ICON"),
          logo: yield* image("LOGO"),
          logoDark: yield* image("LOGO_DARK"),
          accent: yield* fallback("ACCENT", color),
          themeColor: yield* fallback("THEME_COLOR", color),
          backgroundColor: yield* fallback("BACKGROUND_COLOR", color),
          seoTitle: (yield* text(key + "SEO_TITLE")) ?? (home ? yield* text("OS_SEO_TITLE") : undefined),
          seoDescription: (yield* text(key + "SEO_DESCRIPTION")) ??
            (home ? yield* text("OS_SEO_DESCRIPTION") : undefined),
          seoImage: yield* image("SEO_IMAGE"),
          seoImageAlt: yield* fallback("SEO_IMAGE_ALT")
        }

        apps[id] = {
          id,
          name: display,
          shortName: (yield* text(key + "SHORT_NAME")) ?? (home ? yield* text("OS_SHORT_NAME") : undefined) ?? display,
          origin: address,
          ...present(optional)
        }
      })

    yield* add("home", builtins.home, origins.home)
    yield* add("auth", builtins.auth, origins.account)
    yield* add("console", builtins.console, origins.console)
    yield* add("share", builtins.share, origins.share)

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
        docs: yield* url("OS_DOCUMENTATION_URL"),
        support: yield* url("OS_SUPPORT_URL"),
        privacy: yield* url("OS_PRIVACY_URL"),
        terms: yield* url("OS_TERMS_URL")
      }),
      ...(Object.keys(defaults).length ? { defaults: yield* decodeDefaults(defaults) } : {}),
      customName: Boolean(yield* text("OS_NAME")),
      developerTools: dev === "true",
      passkeys: passkeys === "on"
    }
  })
}
