/**
 * Embedded local development and CI files for the standalone CLI.
 * @stability unstable
 * @since 0.0.1
 */
import { platformVersion } from "@envoyos/protocol/Version"

/**
 * The generated local development and CI files: Docker, Compose, Git, pnpm and the release workflow.
 * @internal
 */
export const developmentFiles = {
  ".dockerignore": `*
!package.json
!pnpm-lock.yaml
!pnpm-workspace.yaml
!tsconfig*.json
!app.ts
!server/
!shared/
!web/
**/.env*
`,
  ".env.example": `# Export these in the shell to override pnpm dev defaults.
PORT=4100
# DATABASE_URL=postgresql://app:password@127.0.0.1:5432/app
`,
  // A tag runs the same checks, then publishes. Only the release job can write, and only the release environment
  // holds the publisher key.
  ".github/workflows/release.yml": `name: Release
on:
  push:
    branches: [main]
    tags: ["v*"]
  pull_request:
  workflow_dispatch:
permissions: {}
jobs:
  check:
    runs-on: ubuntu-latest
    permissions:
      contents: read
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
        with:
          persist-credentials: false
      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce
        with:
          node-version-file: .node-version
          package-manager-cache: false
      - uses: pnpm/action-setup@73e46992e05b19abd31f2f3c20e0e7370d762115
      - run: pnpm install --frozen-lockfile
      - run: pnpm check
      - run: pnpm build
      - run: docker build -t local/application:check .
  release:
    if: github.ref_type == 'tag'
    needs: check
    runs-on: ubuntu-latest
    environment: release
    concurrency:
      group: release
      cancel-in-progress: false
    permissions:
      contents: write
      packages: write
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
        with:
          persist-credentials: false
      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce
        with:
          node-version-file: .node-version
          package-manager-cache: false
      - uses: pnpm/action-setup@73e46992e05b19abd31f2f3c20e0e7370d762115
      - run: pnpm install --frozen-lockfile
      - name: Require the tag to match package.json
        run: test "$GITHUB_REF_NAME" = "v$(jq -er .version package.json)"
      # The installer verifies the CLI against the signed EnvoyOS checksums before installing it.
      - name: Install the EnvoyOS CLI
        run: |
          curl --fail --silent --show-error --location --proto '=https' --proto-redir '=https' \\
            https://github.com/envoyos/envoyos/releases/download/v${platformVersion}/install.sh -o "$RUNNER_TEMP/install.sh"
          sh "$RUNNER_TEMP/install.sh"
          echo "$HOME/.local/bin" >> "$GITHUB_PATH"
      - name: Sign in to GitHub Container Registry
        env:
          TOKEN: \${{ github.token }}
        run: echo "$TOKEN" | docker login ghcr.io -u "$GITHUB_ACTOR" --password-stdin
      - name: Push, sign and publish the release
        env:
          ENVOYOS_RELEASE_KEY: \${{ secrets.ENVOYOS_RELEASE_KEY }}
          GH_TOKEN: \${{ github.token }}
        run: envoyos app release --image "ghcr.io/\${GITHUB_REPOSITORY,,}" --repository "$GITHUB_REPOSITORY"
`,
  ".gitignore": `node_modules/
dist/
.env*
!.env.example
*.tsbuildinfo
.npmrc
`,
  "Dockerfile":
    `FROM node:26.15.0-bookworm-slim@sha256:4a5807762790d6e489c993634938788d597859e636be4c5219f4f3690119ba2f AS build
WORKDIR /app
ENV CI=true
RUN npm install --global pnpm@12.29.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=secret,id=npmrc,target=/root/.npmrc pnpm install --frozen-lockfile
COPY . .
RUN --mount=type=secret,id=npmrc,target=/root/.npmrc pnpm build

FROM build AS production
RUN pnpm prune --prod

FROM node:26.15.0-bookworm-slim@sha256:4a5807762790d6e489c993634938788d597859e636be4c5219f4f3690119ba2f
WORKDIR /app
COPY --from=build /app/package.json ./
COPY --from=production /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
USER node
CMD ["node", "dist/server/Main.js"]
`,
  "compose.yaml": `services:
  postgres:
    image: pgvector/pgvector:1.0.0-pg19-trixie@sha256:982950097fbc56a7e66f3e2a064d767c7421bd58cf879d9ea1e4be403e2bb837
    environment:
      POSTGRES_USER: app
      POSTGRES_DB: app
      POSTGRES_PASSWORD: \${POSTGRES_PASSWORD:?Run pnpm dev first}
    ports:
      - "127.0.0.1::5432"
    volumes:
      - notes:/var/lib/postgresql
    healthcheck:
      test: ["CMD", "pg_isready", "-U", "app", "-d", "app"]
      interval: 30s
      start_period: 60s
      start_interval: 1s
      timeout: 3s
      retries: 30
volumes:
  notes:
`,
  "pnpm-workspace.yaml": `savePrefix: ""
verifyDepsBeforeRun: error
minimumReleaseAgeExclude:
  - "@envoyos/*"
  - "@effect/*"
  - effect
`
}

/**
 * The generated `Dev.ts`, which starts local Postgres and the app. With `headless`, it starts only the API.
 * @internal
 */
export const development = (headless: boolean) =>
  `import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { Config, ConfigProvider, Console, Effect, FileSystem, Option, Redacted } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"
import { randomBytes } from "node:crypto"

const localDatabase = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const file = ".env.dev.local"
  if (!(yield* fs.exists(file))) {
    const project = "COMPOSE_PROJECT_NAME=app-" + randomBytes(12).toString("hex")
    const password = "POSTGRES_PASSWORD=" + randomBytes(32).toString("hex")

    yield* fs.writeFileString(file, project + "\\n" + password + "\\n", { mode: 0o600, flag: "wx" })
  }

  const provider = yield* ConfigProvider.fromDotEnv({ path: file })
  const secret = yield* Config.Redacted("POSTGRES_PASSWORD").pipe(Effect.provide(ConfigProvider.layer(provider)))
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const compose = ["compose", "--env-file", file]
  const env = { POSTGRES_PASSWORD: secret }

  const code = yield* spawner.exitCode(ChildProcess.make("docker", [...compose, "up", "-d", "--wait", "postgres"], {
    env,
    extendEnv: true,
    stdout: "inherit",
    stderr: "inherit"
  }))
  if (code !== 0) return yield* Effect.fail("Check Docker Compose and run pnpm dev:logs.")

  const output = yield* spawner.string(ChildProcess.make("docker", [...compose, "port", "postgres", "5432"], {
    env,
    extendEnv: true
  }))
  const endpoint = output.trim()
  if (!/^127\\.0\\.0\\.1:\\d+$/.test(endpoint)) return yield* Effect.fail("Postgres must bind to loopback.")

  yield* Console.log("PostgreSQL is at " + endpoint + ". Run pnpm dev:logs, pnpm dev:stop or pnpm dev:reset.")
  yield* Console.log("pnpm dev:reset deletes the local database.")

  return Redacted.make("postgresql://app:" + encodeURIComponent(Redacted.value(secret)) + "@" + endpoint + "/app")
})

const dev = Effect.gen(function*() {
  const port = yield* Config.Port("PORT").pipe(Config.withDefault(4100))
  const configured = yield* Config.option(Config.Redacted("DATABASE_URL"))
  const url = Option.isSome(configured) ? configured.value : yield* localDatabase
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner

  const run = Effect.fnUntraced(function*(
    command: string,
    args: Array<string>,
    env: Record<string, string | Redacted.Redacted<string>>
  ) {
    const code = yield* spawner.exitCode(ChildProcess.make(command, args, {
      env,
      extendEnv: true,
      stdout: "inherit",
      stderr: "inherit"
    }))
    if (code !== 0) return yield* Effect.fail(command + " exited with status " + code)
  })

  yield* Console.log("Local API at http://127.0.0.1:" + port + "/health. Ctrl+C stops the application.")
  const api = run("node", ["--watch", "server/Main.ts"], { HOST: "127.0.0.1", PORT: String(port), DATABASE_URL: url })
` + (headless ?
    `
  yield* api
` :
    `  const webPort = yield* Config.Port("WEB_PORT").pipe(Config.withDefault(5173))
  const web = run("pnpm", ["exec", "vite", "web", "--host", "127.0.0.1", "--port", String(webPort), "--strictPort"], {
    API_PORT: String(port),
    DATABASE_URL: ""
  })

  yield* Effect.raceFirst(api, web)
`) +
  `})

dev.pipe(Effect.provide(NodeServices.layer), NodeRuntime.runMain)
`
