import { themeBoot } from "@envoyos/ui/theme-boot"
import tailwindcss from "@tailwindcss/vite"
import viteReact from "@vitejs/plugin-react"
import { defineConfig, parseSync, type Plugin } from "vite"

// Navigation needs every title, but importing the demos also loads every product fixture.
const pageMetadata: Plugin = {
  name: "workspace-page-metadata",
  enforce: "pre",
  transform(source, id) {
    if (!id.endsWith("?page-meta")) return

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
}

export default defineConfig(({ mode }) => ({
  envDir: false,
  server: { host: "localhost", port: 4000, strictPort: true },
  build: { outDir: "dist/web", emptyOutDir: true },
  base: mode === "artifact" ? "./" : "/",
  resolve: { tsconfigPaths: true, conditions: ["workspace-source", "browser", "module", "development|production"] },
  plugins: [pageMetadata, themeBoot(), tailwindcss(), viteReact()]
}))
