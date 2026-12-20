/**
 * Render the initial document and installable app identity from the same public record.
 * @stability unstable
 * @since 0.0.1
 */
import { brandImageAt } from "@envoyos/sdk/Branding"
import type { Brand, Branding } from "./Branding.ts"

const escape = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("\"", "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
const json = (value: unknown) => JSON.stringify(value).replaceAll("<", "\\u003c")

function startup(app: Brand, theme: Branding["theme"], id: string) {
  const src = (theme === "dark" ? app.logoDark : app.logo) ?? app.logo ?? app.icon ?? app.logoDark
  const mark = src?.startsWith("/public/branding/")
    ? `<img src="${escape(brandImageAt(src, 180))}" alt="" width="64" height="64" fetchpriority="high">`
    : ""
  const fallback =
    "<svg aria-hidden=\"true\" viewBox=\"0 0 64 64\" width=\"64\" height=\"64\"><rect width=\"64\" height=\"64\" rx=\"14\" fill=\"#202129\"/><path fill=\"#f4f4f6\" d=\"M13 13h15v38H13zM33 34h18v17H33z\"/><path fill=\"#a7b1ff\" d=\"M33 13h18v17H33z\"/></svg>"
  const message = id === "console" ? "Loading your workspace…" : "Opening " + escape(app.name) + "…"
  return `<div data-launch role="status">${fallback}${mark}<span>${message}</span></div>`
}

/**
 * Render an application manifest without changing its installed scope or start route.
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export function manifestFor(template: string, app: Brand) {
  const original = JSON.parse(template)
  const icon = app.icon
  return JSON.stringify({
    ...original,
    name: app.name,
    short_name: app.shortName,
    description: app.description ?? app.seoDescription ?? original.description,
    theme_color: app.themeColor ?? original.theme_color,
    background_color: app.backgroundColor ?? original.background_color,
    icons: icon
      ? icon.startsWith("/")
        ? ([192, 512] as const).map((size) => ({
          src: brandImageAt(icon, size),
          sizes: size + "x" + size,
          type: "image/png"
        }))
        : [{ src: icon, sizes: "any" }]
      : original.icons
  })
}

/**
 * Escape deployment fields at the document boundary before first paint.
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export function documentFor(source: string, installation: Branding, id: string) {
  const app = installation.apps[id]!
  const original = (property: string) =>
    source.match(new RegExp("<meta (?:name|property)=\"" + property + "\" content=\"([^\"]*)\""))?.[1]
  // A title read from the source is already HTML text. Escaping it again would show entities such as `&amp;`.
  const sourceTitle = source.match(/<title>([^<]*)<\/title>/)?.[1]
  const title = app.seoTitle !== undefined ? escape(app.seoTitle) : sourceTitle ?? escape(app.name)
  const description = app.seoDescription ?? app.description ?? original("description") ?? ""
  // A description read from a source `<meta>` is already attribute text, like the source title.
  const descriptionText = app.seoDescription ?? app.description
  const descriptionAttribute = descriptionText !== undefined ? escape(descriptionText) : original("description") ?? ""
  const image = new URL(app.seoImage ?? app.icon ?? original("og:image") ?? "/assets/icon-512.png", app.origin).href
  // Values are attribute-safe markup.
  const metadata: Record<string, string> = {
    "og:title": title.replaceAll("\"", "&quot;"),
    "og:description": descriptionAttribute,
    description: descriptionAttribute,
    "og:site_name": escape(app.name),
    "og:image": escape(image),
    "og:image:alt": escape(app.seoImageAlt ?? app.name),
    "twitter:image": escape(image),
    "theme-color": escape(app.themeColor ?? "#101012")
  }
  const structured = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: app.name,
    description,
    image,
    url: app.origin,
    applicationCategory: "ProductivityApplication",
    operatingSystem: "Web"
  }
  const accent = app.accent
    ? "<style>:root:root{--swatch:" + app.accent + ";--color-accent:" + app.accent + "}</style>"
    : ""
  const head = "<link rel=\"canonical\" href=\"" + escape(app.origin) + "\">" + accent +
    "<script type=\"application/json\" id=\"os-installation\">" + json(installation) + "</script>"
  const scheme = installation.theme === "system" ? "light dark" : installation.theme
  // Loopback supports session-persisted previews. Let the preview boundary choose whether to connect.
  const early = id === "home" || id === "console" ?
    `<script>
    if (!location.hostname.endsWith("localhost") && ${id === "console" ? "true" : "location.pathname === \"/\""}) {
      const url = ${json(installation.origins.api + "/system/bootstrap/" + id)}
      window.envoyosLaunch = fetch(url, {
        credentials: "include", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000)
      }).catch(() => null)
    }
  </script>` :
    ""
  const frame = id === "home" ?
    "[data-launch]::after{inset:auto 0 14px;margin:auto;width:min(78vw,360px);height:64px;border-radius:22px}" :
    id === "console" ?
    `[data-launch]::after{display:none}
    [data-launch] :is(img,svg){width:34px;height:34px;filter:grayscale(1) opacity(.65)}
    @media(min-width:768px){body [data-launch]{inset:8px 8px 8px ${
      installation.defaults?.sidebar === "closed" ? 8 : 244
    }px;border-radius:12px;box-shadow:0 0 0 100vw light-dark(#f5f5f6,#0a0a0b);border:1px solid light-dark(#e8e8eb,#202022);gap:20px}}` :
    ""
  const paint = `<style>
    [data-launch]::after{content:"";position:absolute;pointer-events:none;background:currentColor;opacity:.06}
    ${frame}
    [data-launch]{position:fixed;inset:0;display:grid;place-content:center;justify-items:center;gap:16px;color-scheme:${scheme};background:light-dark(#fafafa,#101012);color:light-dark(#53535a,#b1b1b7);font:500 13px system-ui,sans-serif}
    [data-launch] svg,[data-launch] img{grid-area:1/1}
    [data-launch] img{opacity:0}
    [data-launch] img[data-ready]{opacity:1}
    [data-launch]:has(img[data-ready]) svg{visibility:hidden}
    #root:not(:empty)+[data-launch]{display:none}
  </style>`
  return source
    .replace("<head>", () => "<head>" + paint + early)
    .replace(
      "<div id=\"root\"></div>",
      (root) =>
        root + startup(app, installation.theme, id) +
        (early ? "<script>performance.mark(\"envoyos.frame\")</script>" : "")
    )
    .replace(
      /<html lang="[^"]*"/,
      () => "<html lang=\"" + escape(installation.locale) + "\" data-default-theme=\"" + installation.theme + "\""
    )
    .replace(/<title>[^<]*<\/title>/, () => "<title>" + title + "</title>")
    .replace(
      /<meta (name|property)="([^"]+)" content="[^"]*"[^>]*>/g,
      (tag, attr: string, key: string) =>
        Object.hasOwn(metadata, key)
          ? "<meta " + attr + "=\"" + key + "\" content=\"" + metadata[key] + "\">"
          : tag
    )
    .replace(
      /<script type="application\/ld\+json">.*?<\/script>/s,
      () => "<script type=\"application/ld+json\">" + json(structured) + "</script>"
    )
    .replace(
      /<link rel="(icon|apple-touch-icon)"[^>]*>/g,
      (tag, rel: string) =>
        app.icon
          ? "<link rel=\"" + rel + "\" href=\"" + escape(brandImageAt(app.icon, rel === "icon" ? 32 : 180)) + "\">"
          : tag
    )
    .replace("</head>", () => head + "</head>")
}
