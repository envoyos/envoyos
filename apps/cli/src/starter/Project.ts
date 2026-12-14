/**
 * Generate a self-contained application from the same public release as the CLI.
 * @stability unstable
 * @since 0.0.1
 */
import { platformVersion } from "@envoyos/protocol/Version"
import { Application } from "@envoyos/sdk/Application"

import { development, developmentFiles } from "./Development.ts"
import { serverFiles } from "./Server.ts"
import { webDependencies, webFiles } from "./Web.ts"

const json = (value: object) => JSON.stringify(value, null, 2) + "\n"

/** @internal */
export function project(id: string, name: string, mode: "system" | "custom" | "headless") {
  const browser = mode !== "headless"
  const system = mode === "system"
  const manifest = {
    id,
    name,
    description: "A private collection of journal entries.",
    version: "0.0.1",
    surfaces: browser ? ["api", "web"] as const : ["api"] as const,
    resources: [{ name: "entry", label: "Entry" }],
    capabilities: { required: ["entries.read", "entries.write"], optional: [] }
  }
  Application.make(manifest)

  const packageJson = {
    name: id,
    version: manifest.version,
    private: true,
    type: "module",
    packageManager: "pnpm@12.29.0",
    engines: { node: ">=26.15.0 <27" },
    scripts: {
      dev: "node Dev.ts",
      "dev:logs": "docker compose --env-file .env.dev.local logs postgres",
      "dev:stop": "docker compose --env-file .env.dev.local down",
      "dev:reset": "docker compose --env-file .env.dev.local down --volumes",
      ...(browser ? { preview: "vite web --mode preview --host 127.0.0.1" } : {}),
      migrate: "node server/Migrate.ts",
      test: "vitest run",
      check: (browser ? "vite build web && " : "") + "tsc --noEmit && vitest run",
      build: (browser ? "vite build web && " : "") + "tsc -p tsconfig.server.json",
      start: "node dist/server/Main.js"
    },
    dependencies: {
      "@effect/platform-node": "4.2.1",
      "@envoyos/runtime": platformVersion,
      "@envoyos/sdk": platformVersion,
      effect: "4.2.1",
      ...(browser ?
        {
          "@effect/atom-react": "4.2.1",
          "@envoyos/react": platformVersion,
          ...(system ? { "@envoyos/ui": platformVersion } : {}),
          react: "19.3.1",
          "react-dom": "19.3.1",
          ...webDependencies
        } :
        {})
    },
    devDependencies: {
      "@effect/vitest": "4.2.1",
      "@envoyos/testing": platformVersion,
      "@types/node": "26.6.12",
      typescript: "7.0.2",
      vitest: "5.1.2",
      ...(browser ? { "@types/react": "19.3.3", "@types/react-dom": "19.3.0", vite: "8.4.2" } : {})
    }
  }
  const server = ["app.ts", "server/**/*.ts", "shared/**/*.ts"]

  return {
    ...serverFiles,
    ...developmentFiles,
    ".node-version": "26.15.0\n",
    ".gitignore": developmentFiles[".gitignore"] + (browser ? "web/src/routeTree.gen.ts\n" : ""),
    ".env.example": developmentFiles[".env.example"] + (browser ? "WEB_PORT=5173\n" : ""),
    "Dev.ts": development(!browser),
    "package.json": json(packageJson),
    "tsconfig.json": json({
      compilerOptions: {
        target: "ES2022",
        module: "NodeNext",
        strict: true,
        noEmit: true,
        skipLibCheck: true,
        allowImportingTsExtensions: true,
        rewriteRelativeImportExtensions: true,
        erasableSyntaxOnly: true,
        verbatimModuleSyntax: true,
        types: browser ? ["node", "vite/client"] : ["node"],
        ...(browser ?
          {
            module: "ESNext",
            moduleResolution: "Bundler",
            jsx: "react-jsx",
            lib: ["ES2022", "DOM", "DOM.Iterable"]
          } :
          {})
      },
      include: [...server, "Dev.ts", "test/**/*.ts", ...(browser ? ["web"] : [])]
    }),
    "tsconfig.server.json": json({
      extends: "./tsconfig.json",
      compilerOptions: {
        module: "NodeNext",
        moduleResolution: "NodeNext",
        types: ["node"],
        noEmit: false,
        rootDir: ".",
        outDir: "dist"
      },
      include: server
    }),
    "app.ts": `import { Application } from "@envoyos/sdk/Application"

export const application = Application.make(${json(manifest).trim()})
`,
    "README.md": `# ${id}

Use Node 26.15.0, pnpm 12.29.0 and Docker Compose v2. Run \`pnpm install\` and commit pnpm-lock.yaml.
Run \`pnpm dev\` and open ${browser ? "http://127.0.0.1:5173" : "http://127.0.0.1:4100/openapi.json"}.
${browser ? "Run `pnpm preview` separately for the in-memory UI fixture. Reloading clears its edits.\n" : ""}
The API at http://127.0.0.1:4100 serves one local developer. Anyone who can reach it can change entries.
Keep it on loopback. Never publish it or put it behind a public proxy. Local development skips host authentication.
No provider keys are required. The optional AI declaration grants no access.

### Save an entry

\`\`\`sh
curl -f http://127.0.0.1:4100/health
curl -f http://127.0.0.1:4100/api/entries --json '{"title":"First day","content":"A new journal."}'
curl -f http://127.0.0.1:4100/api/entries
\`\`\`

Use PUT with both fields or DELETE at /api/entries/{id}. Read /openapi.json for the full schema.
Restart the app to confirm the entry persists. Development creates a local PostgreSQL volume.
Ctrl+C stops the application. Use \`pnpm dev:logs\` for diagnostics and \`pnpm dev:stop\` to stop PostgreSQL.
Only \`pnpm dev:reset\` removes this project's local database volume. Keep .env.dev.local private.

To use your own **dedicated** database, export DATABASE_URL before starting. See .env.example for port overrides.
The server applies migrations on startup. Run \`pnpm migrate\` with DATABASE_URL to apply them separately.

### Add a second feature

1. Add a tags table in server/Migrations.ts as version 2. Leave the first SQL string unchanged.
2. Define a tag schema and a tags group with GET /api/tags in shared/Api.ts.
3. Implement the group in server/Tags.ts using SqlClient. Provide both groups to the API layer in server/Entries.ts.
4. Test empty and populated results. Restart twice to check migration replay.${
  browser ? " Add a tags route under web/src/routes." : ""
}

### Verify a release

Run \`pnpm check\`, \`envoyos app build\` and \`envoyos app release --dry-run\`.
Keep the version in app.ts and package.json identical. The workflow verifies the build and Docker image without publishing.
A private registry must be reachable inside the builder. Use \`docker build --secret id=npmrc,src=.npmrc .\` to supply its settings.
For an installed app, set ENVOYOS_ISSUER to the HTTPS API origin, ENVOYOS_ORIGIN to this app’s HTTPS origin,
ENVOYOS_INSTALLATION to its UUID and ENVOYOS_CREDENTIAL to its enrolled secret. Keep the secret on the server.
Preserve the public Host header. Start sign-in at /auth/login. The server checks entries.read or entries.write on each request.
A confirmed reader invitation grants read access to the entire journal. Only the owner may write.

Run \`pnpm start\` with DATABASE_URL for the compiled API. Without installation settings the server accepts only loopback traffic.
${browser ? "Installed servers serve the browser from dist/web.\n" : ""}`,
    "AGENTS.md": `Keep app.ts and shared/Api.ts browser-safe. Derive clients and routes from the same contract.
Use Effect Layers for services, tagged errors for domain failures and numbered, append-only migrations.
Run pnpm check and pnpm build before handing off a change. Never commit secrets or expose the development API.
`,
    ...(browser ? webFiles(id, name, system) : {})
  } satisfies Record<string, string>
}
