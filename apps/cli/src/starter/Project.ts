/**
 * Generate a self-contained application from the same public release as the CLI.
 * @stability unstable
 * @since 0.0.1
 */
import { platformVersion } from "@envoyos/protocol/Version"
import { Manifest } from "@envoyos/sdk/Manifest"
import { Schema } from "effect"

import { automationFiles, automationManifest } from "./Automation.ts"
import { development, developmentFiles } from "./Development.ts"
import { type Example, exampleFiles, exampleManifest, exampleReadme } from "./Examples.ts"
import { serverFiles } from "./Server.ts"
import { webDependencies, webFiles } from "./web/Files.ts"

const json = (value: object) => JSON.stringify(value, null, 2) + "\n"

const sorted = (record: Record<string, string>) =>
  Object.fromEntries(Object.entries(record).sort(([left], [right]) => left < right ? -1 : 1))

/**
 * The manifest of a generated application, for one interface mode, profile and cross-app example. Throws when the
 * combination breaks the manifest rules, for example an example that uses the app itself.
 * @internal
 */
export function starterManifest(
  id: string,
  name: string,
  mode: "system" | "custom" | "headless",
  profile: "data" | "background" | "static" = "data",
  example?: Example
) {
  const browser = mode !== "headless"
  const tool = profile === "static"
  const jobs = profile === "background"
  const added = example ? exampleManifest(example) : undefined

  return Schema.decodeUnknownSync(Manifest)(
    {
      format: 1,
      id,
      name,
      profile,
      version: "0.0.1",
      description: tool ? "Count words locally." : "A private notebook.",
      surfaces: [...browser ? ["web"] : [], ...tool ? [] : ["api"], ...jobs ? ["worker"] : []],
      capabilities: {
        required: tool ? [] : ["notes.read", "notes.write", ...jobs ? ["jobs.run"] : []],
        optional: tool
          ? []
          : [
            "telemetry.emit",
            "notifications.send",
            "sharing.documents",
            ...jobs ? ["mcp.tools"] : [],
            ...added?.optional ?? []
          ]
      },
      ...tool ? {} : {
        notifications: ["review"],
        database: { minimum: 2, recommended: 3, listeners: 0, workflows: 0, requiresIssuer: true },
        access: { actions: ["notes.read", "notes.write"], tester: true },
        resources: [{ name: "note", label: "Note" }]
      },
      ...jobs ?
        {
          jobs: [...automationManifest.jobs, ...added?.jobs ?? []],
          provides: [...automationManifest.provides, ...added?.provides ?? []],
          ...added?.uses ? { uses: added.uses } : {}
        } :
        {}
    },
    { onExcessProperty: "error" }
  )
}

/**
 * Every file of a generated application, keyed by path, for one interface mode, profile and cross-app example.
 * `contract` is the generated contract file the `uses` example calls through.
 * @internal
 */
export function project(
  id: string,
  name: string,
  mode: "system" | "custom" | "headless",
  profile: "data" | "background" | "static" = "data",
  example?: Example,
  contract?: string
) {
  const browser = mode !== "headless"
  const system = mode === "system"
  const tool = profile === "static"
  const jobs = profile === "background"
  const decoded = starterManifest(id, name, mode, profile, example)

  const web = browser ? webDependencies(system, tool) : { dependencies: {}, devDependencies: {} }
  const packageJson = {
    name: id,
    version: decoded.version,
    private: true,
    type: "module",
    scripts: {
      ...tool ? { dev: "vite web --host 127.0.0.1" } : {
        dev: "node Dev.ts",
        "dev:logs": "docker compose --env-file .env.dev.local logs postgres",
        "dev:stop": "docker compose --env-file .env.dev.local down",
        "dev:reset": "docker compose --env-file .env.dev.local down --volumes",
        migrate: "node server/Migrate.ts",
        start: "node dist/server/Main.js"
      },
      test: "vitest run",
      check: (browser ? "vite build web && " : "") + "tsc --noEmit && vitest run",
      build: (browser ? "vite build web && " : "") + "tsc -p tsconfig.server.json"
    },
    dependencies: sorted({
      ...tool ? {} : { "@effect/platform-node": "4.2.2", "@envoyos/runtime": platformVersion },
      "@envoyos/sdk": platformVersion,
      effect: "4.2.2",
      ...web.dependencies
    }),
    devDependencies: sorted({
      "@types/node": "26.6.12",
      typescript: "7.1.2",
      vitest: "5.1.2",
      ...example === "uses" ? { "@envoyos/testing": platformVersion } : {},
      ...web.devDependencies
    }),
    // dprint keeps these after the dependencies.
    packageManager: "pnpm@12.29.0",
    engines: { node: ">=26.15.1 <27" }
  }
  const server = ["app.ts", "server/**/*.ts", "shared/**/*.ts"]

  return {
    ...tool ?
      {
        ".gitignore": developmentFiles[".gitignore"],
        ".dockerignore": "*\n!dist/\ndist/*\n!dist/web/\n",
        Dockerfile: "FROM scratch\nCOPY dist/web/ /public/\n",
        "pnpm-workspace.yaml": developmentFiles["pnpm-workspace.yaml"],
        ".github/workflows/release.yml": developmentFiles[".github/workflows/release.yml"]
      } :
      { ...developmentFiles, ...serverFiles(jobs), "Dev.ts": development(!browser) },
    ...jobs ? automationFiles(example) : {},
    ...exampleFiles(example, contract),
    ".node-version": "26.15.1\n",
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
            // The preview kit uses ES2023 array methods.
            lib: ["ES2023", "DOM", "DOM.Iterable"]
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
    "README.md": `# ${name}

Use Node 26.15.1 and pnpm 12.29.0${tool ? "" : " with Docker Compose v2"}.
Run pnpm install, commit the lockfile and run pnpm dev.
Open http://127.0.0.1:${browser ? "5173" : "4100/openapi.json"}.
${
  tool ?
    "Text stays in your browser. Only dist/web is public. Use a data app for private data or privileged services." :
    `
The loopback API trusts local callers. Never expose this development server to the network.
Save a note with the command below. Reuse the same operation UUID only for identical retries.

    curl http://127.0.0.1:4100/api/notes --json '{"operation":"79e26fb2-7236-4581-80b5-41cb6536ce31","title":"First","content":"Hello"}'

Review reminders require an installed owner session and the optional notifications.send grant. Saving and exporting work without it.
By default only the owner sees private notes. Open a named shared list with /?workspace=family or /api/notes?workspace=family. Use the same name in the Console invitation. Shared names start with a lowercase letter, contain up to 48 lowercase letters, digits or hyphens, and cannot start with test-. Anyone granted that workspace can export its notes. Revoking access retains contributions.
Sharing one note requires an installed owner session and the optional sharing.documents grant. Open Share on a private note. Review the title and text. Keep the current version or include later edits. Give the recipient the link and send any passphrase separately.
Reopen Share to read comments and revoke a link. Deleting the note stops access. Recipients keep any copies they saved.
Testers get a separate example list. Revoking access blocks reads and writes. The app removes test data within an hour after the grant ends, or on the next start. Only owners can send reminders.
Restart pnpm dev and read /api/notes. Download /api/archive before removal.
Stop the database with pnpm dev:stop. Only pnpm dev:reset deletes the development volume.
For schema changes append version 2 in server/Migrations.ts and restart twice.
Production runs migrations separately with node dist/server/Migrate.js. Sign in via /auth/login.
${
  jobs
    ? "Installed owner deletes enqueue note.cleanup in the same transaction. Open Runs in Console for the history. Local and guest deletes clean up immediately.\nGrant the optional mcp.tools capability to offer the search_notes tool to your MCP clients, such as Claude. The worker runs each call as a note.search job over your private notes.\n"
    : ""
}${exampleReadme(example)}`
}
Verify with pnpm check, envoyos app build and envoyos app release --dry-run.
Build the image with docker build -t ${id}:local . after verification.
To publish, create a key with envoyos app keygen outside this directory and store it as the ENVOYOS_RELEASE_KEY secret of a release environment.
Pushing a v${decoded.version} tag then pushes the image to GHCR, signs it and publishes the release that hosts update from. Give hosts pull access to the image.
`,
    ...browser ? webFiles(id, name, system, tool, jobs) : {}
  } satisfies Record<string, string>
}
