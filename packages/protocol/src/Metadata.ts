/**
 * Render the initial document and installable app identity from the same public record.
 * @stability unstable
 * @since 0.0.1
 */
import type { Brand, Branding } from "./Branding.ts"

const escape = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("\"", "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
const json = (value: unknown) => JSON.stringify(value).replaceAll("<", "\\u003c")

const iconAt = (icon: string, size: number) =>
  icon.startsWith("/public/branding/") ? icon + (icon.includes("?") ? "&" : "?") + "size=" + size : icon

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
        ? [192, 512].map((size) => ({ src: iconAt(icon, size), sizes: size + "x" + size, type: "image/png" }))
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
  const title = app.seoTitle ?? source.match(/<title>([^<]*)<\/title>/)?.[1] ?? app.name
  const description = app.seoDescription ?? app.description ?? original("description") ?? ""
  const image = new URL(app.seoImage ?? app.icon ?? original("og:image") ?? "/assets/icon-512.png", app.origin).href
  const metadata: Record<string, string> = {
    "og:title": title,
    "og:description": description,
    description,
    "og:site_name": app.name,
    "og:image": image,
    "og:image:alt": app.seoImageAlt ?? app.name,
    "twitter:image": image,
    "theme-color": app.themeColor ?? "#101012"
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
  return source
    .replace(
      /<html lang="[^"]*"/,
      () => "<html lang=\"" + escape(installation.locale) + "\" data-default-theme=\"" + installation.theme + "\""
    )
    .replace(/<title>[^<]*<\/title>/, () => "<title>" + escape(title) + "</title>")
    .replace(
      /<meta (name|property)="([^"]+)" content="[^"]*"[^>]*>/g,
      (tag, attr: string, key: string) =>
        Object.hasOwn(metadata, key)
          ? "<meta " + attr + "=\"" + key + "\" content=\"" + escape(metadata[key]!) + "\">"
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
          ? "<link rel=\"" + rel + "\" href=\"" + escape(iconAt(app.icon, rel === "icon" ? 32 : 180)) + "\">"
          : tag
    )
    .replace("</head>", () => head + "</head>")
}
