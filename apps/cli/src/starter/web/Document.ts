/**
 * The generated `web/index.html`.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The generated `web/index.html`, titled with the app's name.
 * @internal
 */
export const document = (name: string) => {
  const title = name.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex,nofollow" />
    <title>${title}</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/client.tsx"></script>
  </body>
</html>
`
}
