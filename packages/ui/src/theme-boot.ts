/**
 * The inline script that paints a theme store's choice before the first frame, and the Vite plugin that puts it in an
 * app's `index.html`. It lives apart from the store so the script's text stays out of every entry chunk.
 * @stability unstable
 * @since 0.0.1
 */
import { DARK_QUERY, type ThemeStoreOptions, workspaceTheme } from "./theme-preference.ts"

/**
 * Inline `<head>` script source for a store made with the same options. It reads local storage, then
 * `data-default-theme` on `<html>`, then the system theme, as the store does. With `accentKey`, it also copies the
 * stored accent to `data-accent`, blue when none is stored.
 * @stability unstable
 * @category theme
 * @since 0.0.1
 */
export const themeBootScript = ({ storageKey, accentKey }: ThemeStoreOptions = workspaceTheme): string => {
  // Every byte here ships in each document, so the script is written minified.
  const accent = accentKey === undefined
    ? ""
    : `r.dataset.accent=localStorage.getItem(${JSON.stringify(accentKey)})||"blue";`

  return `(()=>{try{var r=document.documentElement,p=localStorage.getItem(${
    JSON.stringify(storageKey)
  }),d;${accent}p=="light"||p=="dark"||p=="system"||(p=r.dataset.defaultTheme);d=p=="dark"||p!="light"&&matchMedia(${
    JSON.stringify(DARK_QUERY)
  }).matches;r.classList.toggle("dark",d);r.style.colorScheme=d?"dark":"light"}catch(e){}})()`
}

/**
 * A Vite plugin that prepends `themeBootScript(options)` to the document's `<head>`. The shape is Vite's `Plugin`, so
 * the kit needs no Vite dependency.
 * @stability unstable
 * @category theme
 * @since 0.0.1
 */
export const themeBoot = (options: ThemeStoreOptions = workspaceTheme) => {
  const children = themeBootScript(options)

  return {
    name: "envoyos-theme-boot",
    transformIndexHtml: () => [{ tag: "script", children, injectTo: "head-prepend" as const }]
  }
}
