import { themeBoot } from "@envoyos/ui/theme-boot"
import tailwindcss from "@tailwindcss/vite"
import viteReact from "@vitejs/plugin-react"
import { defineConfig, parseSync, type Plugin } from "vite"

// A snippet is copied into an app, so it may import only what an app can: never a catalog helper.
const EXAMPLE_IMPORTS = [
  /^react$/,
  /^@envoyos\/ui\//,
  /^@envoyos\/react-host\//,
  /^effect(\/|$)/,
  /^@tanstack\/react-form$/,
  /^@tanstack\/react-router$/
]

// Navigation needs every title, but importing the demos also loads every product fixture.
function pageMeta(source: string, id: string): string {
  const { program } = parseSync(id.split("?")[0]!, source)

  for (const statement of program.body) {
    if (statement.type !== "ExportNamedDeclaration" || statement.declaration?.type !== "VariableDeclaration") continue

    for (const { id: name, init } of statement.declaration.declarations) {
      if (name.type === "Identifier" && name.name === "meta" && init?.type === "ObjectExpression") {
        return "export default " + source.slice(init.start, init.end)
      }
    }
  }

  throw new Error("Missing catalog metadata in " + id)
}

// A preview renders the example and shows its source from one import, so the snippet is the code that runs. The
// snippet drops the TSDoc blocks the repository's conventions require, which describe the catalog, not the code.
function example(source: string, id: string): string {
  const file = id.slice(0, -"?example".length)
  const { program, comments } = parseSync(file, source)

  for (const statement of program.body) {
    if (
      statement.type !== "ImportDeclaration" &&
      statement.type !== "ExportNamedDeclaration" &&
      statement.type !== "ExportAllDeclaration"
    ) continue

    const from = statement.source?.value
    if (from !== undefined && !EXAMPLE_IMPORTS.some((allowed) => allowed.test(from))) {
      throw new Error(
        `${file} imports "${from}". An example may import only react, @envoyos/ui/*, @envoyos/react-host/*, effect, `
          + "@tanstack/react-form and @tanstack/react-router, so the snippet runs when copied."
      )
    }
  }

  let snippet = source
  for (const comment of comments.toReversed()) {
    if (comment.type !== "Block" || !comment.value.startsWith("*")) continue

    snippet = snippet.slice(0, comment.start).replace(/[ \t]*$/, "")
      + snippet.slice(comment.end).replace(/^[ \t]*\n?/, "")
  }

  const name = JSON.stringify("./" + file.slice(file.lastIndexOf("/") + 1))
  return `export { default } from ${name}\nexport const source = ${JSON.stringify(snippet)}`
}

const pageMetadata: Plugin = {
  name: "workspace-page-metadata",
  enforce: "pre",
  transform(source, id) {
    if (id.endsWith("?page-meta")) return pageMeta(source, id)
    if (id.endsWith("?example")) return example(source, id)
  }
}

export default defineConfig({
  envDir: false,
  server: { host: "localhost", port: 4000, strictPort: true },
  build: { outDir: "dist/web", emptyOutDir: true },
  resolve: { tsconfigPaths: true, conditions: ["workspace-source", "browser", "module", "development|production"] },
  // The scan does not follow the pages' `?example` imports, so a cold cache met an example's dependencies only as a
  // page loaded. Vite then optimized them again, and the page's chunk failed to load or held a second React.
  optimizeDeps: { entries: ["index.html", "controls.html", "src/examples/**/*.tsx"] },
  plugins: [pageMetadata, themeBoot(), tailwindcss(), viteReact()]
})
