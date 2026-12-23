import { previewBundle } from "@envoyos/preview/Vite"
import { themeBoot } from "@envoyos/ui/theme-boot"
import tailwindcss from "@tailwindcss/vite"
import { tanstackRouter } from "@tanstack/router-plugin/vite"
import viteReact from "@vitejs/plugin-react"
import { resolve } from "node:path"
import { defineConfig } from "vite"

// Chunk groups for the build. Every signed-in page loads `App.tsx` and renders inside the `_app` layout, so the modules
// both reach through static imports load on every page. They form one `shell` chunk in place of about 90 shared
// micro-chunks, which adds no bytes to any page. The entry's own modules form `start` first, so the shell group cannot
// pull them into a chunk the entry would then load before sign-in. A module in an import cycle may be missed and stays automatic.
// The overview page joins the shell too. Its loader left the route tree with its component, and without this the
// landing loaded the overview's shared helpers as small chunks of their own (15 files). With it `/` loads 3 files, and
// the shell is still smaller than when it held every page's loader.
// The walk skips the ui-sdk renderer. It imports nearly every ui-sdk component, so following it put components that only
// later pages use, such as the select and the toaster, into every landing (about 9.6 KiB compressed on `/`).
const viaRenderer = (importer: string) => importer.split("?")[0]!.endsWith("/@ui-sdk/core/dist/renderer.js")

const chunkGroups = () => {
  const reached = new Map<string, boolean>()
  const inShell = (
    id: string,
    context: { getModuleInfo(id: string): { readonly importers: ReadonlyArray<string> } | null }
  ): boolean => {
    const known = reached.get(id)
    if (known !== undefined) return known

    reached.set(id, false)
    const path = id.split("?")[0]!
    const result = path.endsWith("/src/App.tsx") || path.endsWith("/src/routes/_app.tsx") ||
      path.endsWith("/src/routes/_app/index.tsx") ||
      (context.getModuleInfo(id)?.importers ?? []).some((importer) =>
        !viaRenderer(importer) && inShell(importer, context)
      )
    reached.set(id, result)
    return result
  }

  return [
    { name: "start", tags: ["$initial"], priority: 2 },
    { name: (id: string, context: Parameters<typeof inShell>[1]) => inShell(id, context) ? "shell" : null, priority: 1 }
  ]
}

// The page and the preview bundle split routes the same way, so the preview also loads a page's code on demand. A
// loader travels with its page's component, so the page's atoms and their API schemas stay out of the shell. The
// pending component stays in the route tree, so a skeleton paints while the page's chunk loads.
const router = () =>
  tanstackRouter({
    target: "react",
    autoCodeSplitting: true,
    codeSplittingOptions: { defaultBehavior: [["loader", "component"], ["errorComponent"], ["notFoundComponent"]] },
    quoteStyle: "double",
    semicolons: false
  })

export default defineConfig({
  envDir: false,
  resolve: { tsconfigPaths: true, conditions: ["workspace-source", "browser", "module", "development|production"] },
  plugins: [
    themeBoot(),
    tailwindcss(),
    router(),
    viteReact(),
    // The preview's own bundle has no chunk groups: the page's groups never see its modules.
    previewBundle({ entry: resolve(import.meta.dirname, "src/preview/root.tsx"), plugins: [router(), viteReact()] })
  ],
  server: { host: "localhost", port: 4004, strictPort: true },
  build: {
    outDir: "dist/web",
    emptyOutDir: true,
    rolldownOptions: {
      output: {
        codeSplitting: { groups: chunkGroups() }
      }
    }
  }
})
