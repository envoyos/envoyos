/**
 * Product-owned source files. Only the selected visual kit contributes CSS.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * Prepare a private standalone web package or a dependency-free module.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function project(id: string, mode: "system" | "independent" | "headless") {
  const files = new Map<string, string>()
  const web = mode !== "headless"
  const directory = web ? "web" : "domain"
  const manifest = {
    name: "@envoyos/" + id + "-" + directory,
    version: "0.0.1",
    private: true,
    type: "module",
    ...(web ?
      {
        scripts: { build: "vite build" },
        dependencies: {
          "@envoyos/react": "workspace:*",
          ...(mode === "system" ? { "@envoyos/ui": "workspace:*" } : {}),
          react: "19.3.1",
          "react-dom": "19.3.1",
          effect: "catalog:"
        },
        devDependencies: {
          ...(mode === "system" ? { "@tailwindcss/vite": "4.3.5" } : {}),
          vite: "catalog:",
          "@types/react": "19.3.3",
          "@types/react-dom": "19.3.0"
        }
      } :
      {})
  }

  files.set(directory + "/package.json", JSON.stringify(manifest, null, 2) + "\n")
  if (!web) return files

  files.set(
    "web/index.html",
    `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${id}</title></head>
<body><div id="root"></div><script type="module" src="/src/Main.tsx"></script></body></html>
`
  )
  if (mode === "system") {
    files.set(
      "web/vite.config.ts",
      `import tailwindcss from "@tailwindcss/vite"
import { defineConfig } from "vite"

export default defineConfig({ plugins: [tailwindcss()] })
`
    )
  }

  if (mode === "independent") files.set("web/src/styles.css", "body { margin: 3rem; font: 1rem/1.5 system-ui; }\n")

  files.set(
    "web/src/Main.tsx",
    `/**
 * Authenticated entry for ${id}.
 * @stability unstable
 * @since 0.0.1
 */
${
  mode === "system"
    ? "import { AccessPanel } from \"@envoyos/ui/access-panel\"\n"
    : ""
}import { session } from "@envoyos/react/Runtime"
import { Effect } from "effect"
import { createRoot } from "react-dom/client"
import "${mode === "independent" ? "./styles.css" : "@envoyos/ui/system.css"}"

const root = createRoot(document.getElementById("root")!)
const api = new URL("/${id}", location.origin)
api.hostname = location.hostname.replace(/^[^.]+/, "api")

session(api.href).pipe(
  Effect.match({
    onFailure: () => root.render(<a href={api.href + "/login"}>Sign in</a>),
    onSuccess: () => root.render(${
      mode === "system" ? `<AccessPanel title="${id}"><p>Signed in</p></AccessPanel>` : `<main><h1>${id}</h1></main>`
    })
  }),
  Effect.runFork
)
`
  )
  return files
}
