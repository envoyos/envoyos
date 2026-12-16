/**
 * Generate a self-contained application from the same public release as the CLI.
 * @stability unstable
 * @since 0.0.1
 */
import { platformVersion } from "@envoyos/protocol/Version"
import { Manifest } from "@envoyos/sdk/Application"
import { Schema } from "effect"

import { assistantFiles, assistantWeb } from "./Assistant.ts"
import { automationFiles, automationManifest } from "./Automation.ts"
import { development, developmentFiles } from "./Development.ts"
import { documentFiles } from "./Documents.ts"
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
    surfaces: browser ? ["api", "web", "worker"] as const : ["api", "worker"] as const,
    database: { minimum: 2, recommended: 5, listeners: 0, workflows: 0, requiresIssuer: true },
    ...automationManifest,
    resources: [{ name: "entry", label: "Entry" }],
    intelligence: [
      { role: "summarization", title: "Summarize drafts", modes: ["text"], streaming: false, tools: false },
      { role: "classification", title: "Suggest tags", modes: ["structured"], streaming: false, tools: false },
      { role: "rewriting", title: "Rewrite drafts", modes: ["text"], streaming: false, tools: false },
      { role: "embeddings", title: "Related entries", modes: ["embedding"], streaming: false, tools: false }
    ] as const,
    capabilities: {
      required: ["entries.read", "entries.write"],
      optional: [
        "jobs.run",
        "events.publish",
        "events.receive",
        "notifications.send",
        "telegram.commands",
        "mcp.tools",
        "telemetry.emit",
        "intelligence.use",
        "connections.list",
        "connections.execute",
        "search.index",
        "search.content",
        "search.semantic",
        "storage.objects.reserve",
        "storage.objects.write",
        "storage.objects.publish",
        "storage.objects.read",
        "storage.objects.share"
      ]
    }
  }
  const decoded = Schema.decodeUnknownSync(Manifest)({ format: 1, ...manifest }, { onExcessProperty: "error" })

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
    ...assistantFiles,
    ...automationFiles,
    ...serverFiles,
    ...documentFiles,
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

export const application = Application.make(${json(decoded).trim()})
`,
    "README.md": `# ${id}

Use Node 26.15.0, pnpm 12.29.0 and Docker Compose v2. Run \`pnpm install\` and commit pnpm-lock.yaml.
Run \`pnpm dev\` and open ${browser ? "http://127.0.0.1:5173" : "http://127.0.0.1:4100/openapi.json"}.
${browser ? "Run `pnpm preview` separately for the in-memory UI fixture. Reloading clears its edits.\n" : ""}
The API at http://127.0.0.1:4100 serves one local developer. Anyone who can reach it can change entries.
Keep it on loopback. Never publish it or put it behind a public proxy. Local development skips host authentication.
No provider keys are required. Optional storage and search declarations require explicit grants when installed.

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
Only development runs migrations at startup. Before starting an installed server, run
\`node dist/server/Migrate.js\` with the migration role. Use a separate runtime role for the API.

### Sync and move data

${
  browser
    ? "Save while disconnected in a signed-in tab. Use Sync now after reconnecting. Resolve conflicting edits by choosing a version. Devices & export lets you stop a device, download a JSON archive and check an import before applying it.\n"
    : ""
}
POST /api/sync/pull with a device UUID and null cursor for the first snapshot. Persist changes and the cursor together.
POST /api/sync/push with the device, operation UUID, entry ID, base revision and value. Use null to delete.
Reuse the operation UUID and exact payload on retry. Keep both versions until the owner resolves a conflict.
Stopping a device blocks its sync ID. It cannot erase local copies or revoke login credentials.
Installed attachments require object grants. Local files live in PostgreSQL. The inline limit is 1 MiB per file.
A shared link gives anyone with the URL access to the attached version for 24 hours. Revoke it from Devices & export.
Detaching the file does not revoke a link or erase earlier downloads.
Writing tools are optional. Grant intelligence.use and assign roles in Console. Private requests need a local model. Related entries compares up to five recent entries. Grant connections.list and connections.execute for GitHub. Bind github.issues.list to the journal slot. The app never sends a draft to GitHub.

Use GET /api/archive for synced entries and attachments. Store it privately.
POST /api/archive with the archive and a null review. Send the returned review with the same archive to import.
The archive excludes login, device and sharing state. A duplicate import reports conflicts.

### Automate entries

Grant jobs.run to enable the outbound worker. POST to /system/schedules with the installation UUID as app,
digest.weekly as job, {} as input, a weekly rule, catch_up_once as misfire and 3600000 as expiresAfterMs. Grant notifications.send for the summary.ready category.
It reports the number of entries updated in the last seven days. It never sends their contents.
Grant telegram.commands and link your private chat to capture text with the capture command.
Grant mcp.tools and authorize the append tool on an MCP client to request a new entry with title and content.
Approve each write in Console. For automations grant events.receive and map title and content to entry.create.
Retries use one receipt per run. A manual rerun creates another entry.

Grant events.publish for entry.created. The outbox sends the entry ID and revision on an owner request.
Automation writes do not emit this event. Grant telemetry.emit for request timings.
All of these grants are optional. Local editing works without a worker.

### Add a second feature

1. Add a tags table in server/Migrations.ts as version 4. Leave existing steps unchanged.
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
    ...(browser ? { ...webFiles(id, name, system), ...assistantWeb } : {})
  } satisfies Record<string, string>
}
