/**
 * Product-owned source files. Only the selected visual kit contributes CSS.
 * @stability unstable
 * @since 0.0.1
 */
import { platformVersion } from "@envoyos/protocol/Version"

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
    version: platformVersion,
    private: true,
    type: "module",
    ...(web ?
      {
        scripts: { dev: "vite dev", build: "vite build" },
        dependencies: {
          "@envoyos/react": "workspace:*",
          ...(mode === "system" ? { "@envoyos/react-host": "workspace:*", "@envoyos/ui": "workspace:*" } : {}),
          effect: "catalog:",
          react: "19.3.1",
          "react-dom": "19.3.1"
        },
        devDependencies: {
          "@tailwindcss/vite": "4.3.5",
          "@types/react": "19.3.3",
          "@types/react-dom": "19.3.0",
          "@vitejs/plugin-react": "6.3.1",
          tailwindcss: "4.3.5",
          vite: "catalog:"
        }
      } :
      {})
  }

  files.set(directory + "/package.json", JSON.stringify(manifest, null, 2) + "\n")
  if (!web) return files

  files.set(
    "web/public/assets/icon.svg",
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect fill="#111318" width="64" height="64" rx="14"/><text x="32" y="46" text-anchor="middle" fill="white" font-family="sans-serif" font-size="40">${
      id.charAt(0).toUpperCase()
    }</text></svg>
`
  )
  files.set(
    "web/public/assets/app.webmanifest",
    JSON.stringify(
      {
        name: id,
        short_name: id,
        start_url: "/",
        display: "standalone",
        icons: [{ src: "/assets/icon.svg", sizes: "any", type: "image/svg+xml" }]
      },
      null,
      2
    ) + "\n"
  )
  files.set(
    "web/index.html",
    `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${id}</title>
<meta name="robots" content="noindex,nofollow">
<meta name="description" content="">
<meta name="theme-color" content="#101012">
<meta property="og:title" content="${id}">
<meta property="og:description" content="">
<meta property="og:site_name" content="${id}">
<meta property="og:image" content="/assets/icon.svg">
<meta property="og:image:alt" content="${id}">
<link rel="manifest" href="/assets/app.webmanifest">
<link rel="icon" href="/assets/icon.svg">
</head>
<body><div id="root"></div><script type="module" src="/src/client.tsx"></script></body></html>
`
  )
  files.set(
    "web/vite.config.ts",
    `import tailwindcss from "@tailwindcss/vite"
import viteReact from "@vitejs/plugin-react"
import { defineConfig } from "vite"

export default defineConfig({
  envDir: false,
  resolve: { tsconfigPaths: true, conditions: ["workspace-source", "browser", "module", "development|production"] },
  plugins: [tailwindcss(), viteReact()],
  server: { host: "localhost" },
  build: { outDir: "dist/web", emptyOutDir: true }
})
`
  )

  files.set(
    "web/src/styles.css",
    `@import "${mode === "system" ? "@envoyos/ui/system.css" : "tailwindcss"}";
${mode === "system" ? "@import \"@envoyos/react-host/access.css\";\n" : ""}@source "./";
`
  )

  files.set(
    "web/src/client.tsx",
    `/**
 * Authenticated entry for ${id}.
 * @stability unstable
 * @since 0.0.1
 */
${
  mode === "system"
    ? "import { AccessPanel } from \"@envoyos/react-host/AccessPanel\"\n"
    : ""
}import { installation, origins } from "@envoyos/react/Branding"
import { session } from "@envoyos/react/Runtime"
import { Effect } from "effect"
import { createRoot } from "react-dom/client"
import "./styles.css"

const root = createRoot(document.getElementById("root")!)
const api = new URL("/${id}", origins("app").api)
const name = installation?.apps["${id}"]?.name ?? "${id}"

session(api.href).pipe(
  Effect.match({
    onFailure: () => root.render(<a href={api.href + "/login"}>Sign in</a>),
    onSuccess: () =>
      root.render(
        ${
          mode === "system"
            ? `<AccessPanel app="${id}" title={name}>
          <p>Signed in</p>
        </AccessPanel>`
            : `<main className="p-12">
          <h1>{name}</h1>
        </main>`
        }
      )
  }),
  Effect.runFork
)
`
  )
  return files
}
