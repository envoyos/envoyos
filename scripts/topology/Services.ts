/**
 * The one definition of every Core service. `Render.ts` turns it into each checked-in Compose stack.
 * @stability unstable
 * @since 0.0.1
 */
import type { Profile } from "./Hardening.ts"

/**
 * Where a stack runs. `installer` is the recipe the `envoyos` CLI ships in `envoyos.tar.gz`. `dokploy` is the template
 * the release publishes for Dokploy, which keeps credentials in volumes that the `keys` job fills.
 * @stability unstable
 * @category topology
 * @since 0.0.1
 */
export type Target = "installer" | "dokploy"

/**
 * A signed release image. Each role is a Compose variable that the CLI sets or the release publisher replaces.
 * @stability unstable
 * @category topology
 * @since 0.0.1
 */
export type Role = "server" | "web" | "maintenance" | "agent" | "collector"

/**
 * A third-party image, named by its stage in `infrastructure/images.Dockerfile`.
 * @stability unstable
 * @category topology
 * @since 0.0.1
 */
export type Pinned = (typeof pinned)[number]

/**
 * Every third-party image a stack may use.
 * @stability unstable
 * @category topology
 * @since 0.0.1
 */
export const pinned = ["pgvector", "caddy", "cloudflared", "valkey"] as const

/**
 * What a service's Compose keys may depend on: the target, and the reference the stack uses for a pinned image.
 * @stability unstable
 * @category topology
 * @since 0.0.1
 */
export interface Context {
  readonly target: Target
  readonly image: (name: Pinned) => string
}

/**
 * The Compose keys a service sets beyond its image, hardening, limits and probe.
 * @stability unstable
 * @category topology
 * @since 0.0.1
 */
export interface Compose {
  readonly profiles?: ReadonlyArray<string>
  readonly entrypoint?: ReadonlyArray<string>
  readonly command?: ReadonlyArray<string>
  readonly user?: string
  readonly group_add?: ReadonlyArray<string>
  readonly depends_on?: Readonly<Record<string, { readonly condition: string }>>
  readonly networks?: ReadonlyArray<string> | Readonly<Record<string, object>>
  readonly network_mode?: string
  readonly ports?: ReadonlyArray<string>
  readonly expose?: ReadonlyArray<string>
  readonly env_file?: ReadonlyArray<{ readonly path: string; readonly format: string }>
  /** A `null` value passes the variable through from the stack's environment. */
  readonly environment?: Readonly<Record<string, string | null>>
  readonly secrets?: ReadonlyArray<string>
  readonly volumes?: ReadonlyArray<string | object>
  readonly cap_add?: ReadonlyArray<string>
  readonly shm_size?: string
}

/**
 * A healthcheck command and the timing that differs from `probeTiming`.
 * @stability unstable
 * @category topology
 * @since 0.0.1
 */
export interface Probe {
  readonly test: ReadonlyArray<string>
  readonly timeout?: string
  readonly retries?: number
  readonly start_period?: string
  readonly start_interval?: string
}

interface Definition {
  readonly name: string
  readonly profile: Profile
  /** A `local` tag stands in when the stack names no release image, for a service behind an optional profile. */
  readonly image: Role | { readonly role: Role; readonly local: string } | { readonly pinned: Pinned }
  readonly compose: (context: Context) => Compose
}

/**
 * A service that keeps running. It restarts unless stopped and carries memory and process limits, a stop grace period
 * and a probe, or the reason it has none.
 * @stability unstable
 * @category topology
 * @since 0.0.1
 */
export interface LongService extends Definition {
  readonly lifetime: "long"
  readonly limits: { readonly memory: string; readonly pids: number; readonly cpus?: number }
  readonly stopGrace: string
  readonly probe: Probe | { readonly none: string }
}

/**
 * A job that runs to completion, such as provisioning or migration.
 * @stability unstable
 * @category topology
 * @since 0.0.1
 */
export interface Job extends Definition {
  readonly lifetime: "once"
}

/**
 * One service of a stack.
 * @stability unstable
 * @category topology
 * @since 0.0.1
 */
export type Service = LongService | Job

/**
 * One generated Compose file. An overlay adds `extend` fragments to services of the file it is applied over.
 * @stability unstable
 * @category topology
 * @since 0.0.1
 */
export interface Stack {
  readonly file: string
  readonly target: Target
  readonly note?: string
  readonly services: ReadonlyArray<Service>
  readonly extend?: Readonly<Record<string, Compose>>
  readonly volumes?: Readonly<Record<string, object>>
  readonly secrets?: Readonly<Record<string, object>>
  readonly networks?: Readonly<Record<string, object>>
}

const healthy = { condition: "service_healthy" }
const started = { condition: "service_started" }

const completed = { condition: "service_completed_successfully" }

const raw = (path: string) => [{ path, format: "raw" }]

// Dokploy passes these from the application's environment. The CLI writes them to an env file instead.
const passed = (names: ReadonlyArray<string>) => Object.fromEntries(names.map((name) => [name, null]))

const site = {
  DOMAIN: "${OS_DOMAIN:?Set OS_DOMAIN}",
  OS_DOMAIN: "${OS_DOMAIN}",
  OS_HOME_SUBDOMAIN: "${OS_HOME_SUBDOMAIN:-}",
  OS_NAME: "${OS_NAME:-Workspace}"
}

const keys: Job = {
  name: "keys",
  lifetime: "once",
  profile: "keys",
  image: "maintenance",
  compose: () => ({
    command: ["keys"],
    network_mode: "none",
    volumes: [
      "providers_config:/keys/providers",
      "agent:/keys/managed",
      "evidence:/keys/managed/evidence",
      "admin:/keys/admin",
      "migrate:/keys/migrate",
      "runtime:/keys/server",
      "encryption:/keys/backup",
      "database:/database",
      "archive:/archive",
      "reports:/reports"
    ]
  })
}

const postgres: LongService = {
  name: "postgres",
  lifetime: "long",
  profile: "upstream",
  image: { pinned: "pgvector" },
  // Each connection is a process. The ceiling leaves room for app pools above the platform's own connections.
  limits: { memory: "1024m", pids: 1024 },
  stopGrace: "60s",
  probe: {
    test: ["CMD", "pg_isready", "-h", "127.0.0.1", "-U", "postgres", "-d", "workspace"],
    timeout: "3s",
    retries: 3
  },
  compose: ({ target }) =>
    target === "installer" ?
      {
        command: ["postgres", "-c", "envoyos.platform_connections=${PLATFORM_CONNECTIONS:-24}"],
        networks: ["database"],
        environment: { POSTGRES_PASSWORD_FILE: "/run/secrets/postgres_password", POSTGRES_DB: "workspace" },
        secrets: ["postgres_password"],
        volumes: ["pgdata:/var/lib/postgresql", "socket:/var/run/postgresql"],
        shm_size: "256m"
      } :
      {
        depends_on: { keys: completed },
        networks: ["private"],
        environment: { POSTGRES_PASSWORD_FILE: "/keys/admin/postgres_password", POSTGRES_DB: "workspace" },
        volumes: ["database:/var/lib/postgresql", "admin:/keys/admin:ro", "socket:/var/run/postgresql"],
        shm_size: "256m"
      }
}

const provision: Job = {
  name: "provision",
  lifetime: "once",
  profile: "contained",
  image: "maintenance",
  compose: ({ target }) =>
    target === "installer" ?
      {
        profiles: ["provision"],
        command: ["portable"],
        depends_on: { postgres: healthy },
        networks: ["database"],
        environment: { PGUSER: "postgres" },
        secrets: ["postgres_password", "runtime_password", "migrator_password", "engine_password"],
        volumes: ["archive:/archive", "reports:/reports"],
        // The portable job hands the backup directories to the postgres user.
        cap_add: ["CHOWN", "FOWNER", "DAC_OVERRIDE"]
      } :
      {
        command: ["provision"],
        depends_on: { postgres: healthy },
        networks: ["private"],
        environment: { PGUSER: "postgres" },
        volumes: ["admin:/keys/admin:ro", "migrate:/keys/migrate:ro", "runtime:/keys/server:ro"]
      }
}

const migrate: Job = {
  name: "migrate",
  lifetime: "once",
  profile: "contained",
  image: "server",
  compose: ({ target }) =>
    target === "installer" ?
      {
        profiles: ["migrate"],
        command: ["node", "apps/server/bundle/Migrate.js"],
        depends_on: { postgres: healthy },
        networks: ["database"],
        environment: { MIGRATOR_PASSWORD_FILE: "/run/secrets/migrator_password" },
        secrets: ["migrator_password"]
      } :
      {
        command: ["node", "apps/server/bundle/Migrate.js"],
        depends_on: { provision: completed },
        networks: ["private"],
        environment: { MIGRATOR_PASSWORD_FILE: "/keys/migrate/migrator_password" },
        volumes: ["migrate:/keys/migrate:ro"]
      }
}

const server: LongService = {
  name: "server",
  lifetime: "long",
  profile: "contained",
  image: "server",
  limits: { memory: "2048m", pids: 512 },
  stopGrace: "30s",
  probe: { test: ["CMD", "node", "apps/server/bundle/Healthcheck.js"], timeout: "4s", retries: 3 },
  compose: ({ target }) => {
    const shared = {
      ENVIRONMENT: "production",
      ROLE: "all",
      FIXTURES: "false",
      BACKUP_REPORTS: "core",
      OS_AGENT_DIR: "/exchange",
      OS_PROVIDER_DIR: "/providers",
      STORAGE_DIRECTORY: "/files",
      // Every public request passes a front proxy (the HTTPS listener, the tunnel, a host proxy or Dokploy's) and then
      // the edge. Each appends its peer to X-Forwarded-For, so the client is two entries from the end.
      RATE_LIMIT_CLIENT: "forwarded",
      RATE_LIMIT_TRUSTED_HOPS: "2"
    }
    const exchange = ["reports:/run/backup-reports/core:ro", "requests:/exchange/in", "receipts:/exchange/out:ro"]

    return target === "installer" ?
      {
        depends_on: { postgres: healthy },
        networks: ["application", "database", "providers"],
        env_file: raw("${SERVER_ENV:?provide private environment}"),
        environment: {
          DOMAIN: "${DOMAIN:?set installation domain}",
          OS_DOMAIN: "${DOMAIN:?set installation domain}",
          ...shared,
          RUNTIME_PASSWORD_FILE: "/run/secrets/runtime_password",
          ENGINE_PASSWORD_FILE: "/run/secrets/engine_password",
          VAULT_FILE: "/run/secrets/vault",
          ARCHIVE_KEY_FILE: "/run/secrets/archive_key",
          CONTROL_KEY_FILE: "/run/secrets/control_key",
          OS_CONTROL_DIR: "/run/control"
        },
        secrets: ["runtime_password", "engine_password", "vault", "archive_key", "control_key"],
        volumes: [
          ...exchange,
          "./state/managed/evidence:/run/backup-reports/core-kit:ro",
          "./state/providers:/providers:ro",
          "files:/files",
          {
            type: "bind",
            source: "./branding",
            target: "/branding",
            read_only: true,
            bind: { create_host_path: false }
          },
          { type: "bind", source: "./control", target: "/run/control", bind: { create_host_path: false } }
        ]
      } :
      {
        depends_on: { migrate: completed },
        networks: { private: {}, providers: {}, application: { aliases: ["envoyos-private-api"] } },
        environment: {
          ...site,
          ...shared,
          OWNER_SETUP_MODE: "${OWNER_SETUP_MODE:-protected}",
          RUNTIME_PASSWORD_FILE: "/keys/server/runtime_password",
          ENGINE_PASSWORD_FILE: "/keys/server/engine_password",
          VAULT_FILE: "/keys/server/vault",
          ARCHIVE_KEY_FILE: "/keys/server/archive_key",
          ...passed([
            "STORAGE_PROVIDER",
            "STORAGE_ACCESS_KEY_ID",
            "STORAGE_SECRET_ACCESS_KEY",
            "STORAGE_BUCKET",
            "STORAGE_ENDPOINT",
            "STORAGE_REGION",
            "TELEGRAM_BOT_TOKEN",
            "TELEGRAM_BOT_USERNAME",
            "TELEGRAM_WEBHOOK_SECRET",
            "TELEMETRY_PROVIDER",
            "TELEMETRY_ENDPOINT",
            "AXIOM_READ_TOKEN",
            "AXIOM_DOMAIN",
            "AXIOM_LOGS",
            "AXIOM_TRACES",
            "AXIOM_METRICS"
          ])
        },
        volumes: [
          ...exchange,
          "evidence:/run/backup-reports/core-kit:ro",
          "providers_config:/providers:ro",
          "files:/files",
          "runtime:/keys/server:ro"
        ]
      }
  }
}

const edge: LongService = {
  name: "edge",
  lifetime: "long",
  profile: "contained",
  image: "web",
  limits: { memory: "256m", pids: 128 },
  stopGrace: "10s",
  // BusyBox wget fails on an error status and costs far less than starting Node for each probe.
  probe: {
    test: ["CMD-SHELL", "wget -q --spider --header \"Host: $$(cat /tmp/home-host)\" http://127.0.0.1:8080/index.html"],
    timeout: "3s",
    retries: 3
  },
  compose: ({ target }) =>
    target === "installer" ?
      {
        depends_on: { server: healthy },
        networks: ["edge", "application"],
        ports: ["127.0.0.1:${EDGE_PORT:-8080}:8080"],
        env_file: raw("${EDGE_ENV:?provide public environment}"),
        environment: { DOMAIN: "${DOMAIN:?set installation domain}", OS_DOMAIN: "${DOMAIN:?set installation domain}" },
        volumes: ["./state/provider-origin:/provider-origin:ro"]
      } :
      {
        depends_on: { server: healthy },
        // Dokploy's proxy reaches the edge on the default network. No other service joins it.
        networks: ["application", "default"],
        expose: ["8080"],
        environment: { ...site, API_UPSTREAM: "envoyos-private-api:8080", SHARE_STORAGE_ORIGIN: null },
        volumes: ["provider_origin:/provider-origin:ro"]
      }
}

// Compose cannot mount an inline config into a read-only container, so the listener reads its Caddyfile from stdin.
const https: LongService = {
  name: "https",
  lifetime: "long",
  profile: "contained",
  image: { pinned: "caddy" },
  limits: { memory: "128m", pids: 128 },
  stopGrace: "10s",
  probe: { none: "Caddy has no probe command, and its admin API listens only on a socket inside the container." },
  compose: () => ({
    profiles: ["https"],
    entrypoint: ["/bin/sh", "-ec"],
    command: [
      [
        "if test -s /provider-origin/https.caddy; then",
        "  exec caddy run --config /provider-origin/https.caddy --adapter caddyfile",
        "fi",
        "exec caddy run --config - --adapter caddyfile <<EOF",
        "$$CADDYFILE",
        "EOF",
        ""
      ].join("\n")
    ],
    depends_on: { edge: healthy },
    networks: ["edge"],
    ports: ["${HTTP_BIND:-80:80}", "${HTTPS_BIND:-443:443}"],
    environment: {
      CADDYFILE: [
        "{",
        "  admin unix//tmp/https.sock",
        "  persist_config off",
        "  servers {",
        "    protocols h1 h2",
        "  }",
        "}",
        "${HTTPS_HOSTS:-localhost} {",
        "  reverse_proxy edge:8080",
        "}",
        ""
      ].join("\n")
    },
    volumes: ["certificates:/data", "./state/provider-origin:/provider-origin:ro"],
    cap_add: ["NET_BIND_SERVICE"]
  })
}

const agent: LongService = {
  name: "agent",
  lifetime: "long",
  profile: "contained",
  image: "agent",
  // The agent runs the Docker and Compose clients as children inside its own limit.
  limits: { memory: "512m", pids: 256 },
  stopGrace: "30s",
  probe: { none: "A long host operation holds the agent loop, so any liveness signal would report it unhealthy." },
  compose: ({ target, image }) => {
    const pins = {
      CADDY_IMAGE: image("caddy"),
      CLOUDFLARED_IMAGE: image("cloudflared"),
      VALKEY_IMAGE: image("valkey")
    }
    return {
      depends_on: { edge: started, server: healthy },
      networks: ["providers"],
      environment: target === "installer" ?
        {
          PROJECT: "${COMPOSE_PROJECT_NAME:?Provide a Compose project}",
          OS_INSTALL_METHOD: "portable",
          OS_PRIMARY_TLS: "${HTTPS_HOSTS:-}",
          OS_LOG_MAX_SIZE_MB: "${OS_LOG_MAX_SIZE_MB:-10}",
          OS_LOG_MAX_FILES: "${OS_LOG_MAX_FILES:-3}",
          OS_ROUTING: "${OS_ROUTING:-explicit}",
          OS_HOME_SUBDOMAIN: "${OS_HOME_SUBDOMAIN:-}",
          OS_HEARTBEAT_URL: "${OS_HEARTBEAT_URL:-}",
          OS_DOMAIN: "${DOMAIN}",
          ...pins
        } :
        {
          PROJECT: "${COMPOSE_PROJECT_NAME:?Provide a Compose project}",
          OS_INSTALL_METHOD: "dokploy",
          OS_LOG_MAX_SIZE_MB: "${OS_LOG_MAX_SIZE_MB:-10}",
          OS_LOG_MAX_FILES: "${OS_LOG_MAX_FILES:-3}",
          OS_ROUTING: "${OS_ROUTING:-explicit}",
          OS_HOME_SUBDOMAIN: "${OS_HOME_SUBDOMAIN:-}",
          OS_HEARTBEAT_URL: "${OS_HEARTBEAT_URL:-}",
          OS_DOMAIN: "${OS_DOMAIN}",
          ...pins
        },
      volumes: target === "installer" ?
        [
          "./state/provider-origin:/provider-origin",
          "/var/run/docker.sock:/var/run/docker.sock",
          "./:/installation:ro",
          "./state/managed:/host",
          "./state/providers:/providers",
          "requests:/exchange/in",
          "receipts:/exchange/out"
        ] :
        [
          "provider_origin:/provider-origin",
          "/var/run/docker.sock:/var/run/docker.sock",
          "admin:/keys/admin:ro",
          "migrate:/keys/migrate:ro",
          "runtime:/keys/server:ro",
          "encryption:/keys/backup:ro",
          "agent:/host",
          "evidence:/host/evidence",
          "providers_config:/providers",
          "requests:/exchange/in",
          "receipts:/exchange/out"
        ],
      cap_add: ["DAC_OVERRIDE"]
    }
  }
}

// The backup day starts at this hour in the owner's zone. `envoyos init` records the host's zone.
const day = { OS_BACKUP_ZONE: "${OS_BACKUP_ZONE:-UTC}", OS_BACKUP_HOUR: "${OS_BACKUP_HOUR:-3}" }

const backup: LongService = {
  name: "backup",
  lifetime: "long",
  profile: "contained",
  image: "maintenance",
  // The recovery drill starts a second PostgreSQL cluster and refuses to run with less than 256 MiB left.
  limits: { memory: "1024m", pids: 256 },
  stopGrace: "30s",
  probe: { test: ["CMD", "sh", "/maintenance/backup.sh", "health"], start_period: "15m", start_interval: "1m" },
  compose: ({ target }) =>
    target === "installer" ?
      {
        command: ["backup"],
        user: "postgres",
        group_add: ["1000"],
        networks: ["providers"],
        env_file: raw("${BACKUP_ENV:?provide backup environment}"),
        environment: day,
        volumes: [
          "socket:/var/run/postgresql:ro",
          "./secrets/archive_key:/keys/backup/archive_key:ro",
          "./state/providers:/providers:ro",
          "files:/files:ro",
          "./secrets/backup_password:/keys/backup/backup_password:ro",
          "./state/managed/evidence:/evidence:ro",
          "staging:/var/lib/postgresql",
          "archive:/archive",
          "reports:/reports"
        ]
      } :
      {
        command: ["backup"],
        user: "postgres",
        group_add: ["1000"],
        depends_on: { server: healthy },
        networks: ["archive"],
        environment: {
          ...day,
          ...passed([
            "STORAGE_BUCKET",
            "STORAGE_ENDPOINT",
            "BACKUP_OBJECT_BUCKET",
            "BACKUP_OBJECT_ENDPOINT",
            "BACKUP_OBJECT_REGION",
            "BACKUP_OBJECT_ACCESS_KEY_ID",
            "BACKUP_OBJECT_SECRET_ACCESS_KEY",
            "BACKUP_MAX_MB",
            "BACKUP_RESERVE_MB",
            "BACKUP_REGION",
            "BACKUP_ENDPOINT",
            "BACKUP_BUCKET",
            "BACKUP_ACCESS_KEY_ID",
            "BACKUP_SECRET_ACCESS_KEY"
          ])
        },
        volumes: [
          "files:/files:ro",
          "providers_config:/providers:ro",
          "evidence:/evidence:ro",
          "socket:/var/run/postgresql:ro",
          "encryption:/keys/backup:ro",
          "staging:/var/lib/postgresql",
          "archive:/archive",
          "reports:/reports"
        ]
      }
}

const collector: LongService = {
  name: "collector",
  lifetime: "long",
  profile: "contained",
  image: { role: "collector", local: "envoyos-collector:local" },
  limits: { memory: "160m", pids: 64, cpus: 0.35 },
  stopGrace: "10s",
  probe: { none: "The collector image has no shell or probe command." },
  compose: () => ({
    profiles: ["axiom"],
    networks: ["providers"],
    environment: {
      GOMEMLIMIT: "100MiB",
      GOMAXPROCS: "1",
      // Compose cannot write a secret from the environment into a read-only container.
      ...passed(["AXIOM_TOKEN", "AXIOM_DOMAIN", "AXIOM_LOGS", "AXIOM_TRACES", "AXIOM_METRICS"])
    }
  })
}

const valkey: LongService = {
  name: "valkey",
  lifetime: "long",
  // The command replaces the image entrypoint that would drop root, so the service names the image's valkey user.
  profile: "contained",
  image: { pinned: "valkey" },
  limits: { memory: "${OS_VALKEY_MEMORY_MB:-128}m", pids: 64 },
  stopGrace: "10s",
  probe: {
    test: ["CMD-SHELL", "VALKEYCLI_AUTH=\"$$(cat /run/secrets/valkey_password)\" valkey-cli ping | grep -qx PONG"],
    timeout: "2s",
    retries: 3
  },
  compose: () => ({
    user: "999:1000",
    command: [
      "sh",
      "-ec",
      [
        "case \"$$OS_VALKEY_MEMORY_MB\" in \"\"|*[!0-9]*|0*) exit 1 ;; esac",
        "test \"$$OS_VALKEY_MEMORY_MB\" -ge 32 && test \"$$OS_VALKEY_MEMORY_MB\" -le 16384 || exit 1",
        "password=\"$$(cat /run/secrets/valkey_password)\"",
        "case \"$$password\" in \"\"|*[!a-zA-Z0-9_-]*) exit 1 ;; esac",
        "exec valkey-server - --maxmemory \"$$((OS_VALKEY_MEMORY_MB / 2))mb\" --maxmemory-policy allkeys-lru "
        + "--save \"\" --appendonly no <<EOF",
        "requirepass $$password",
        "EOF",
        ""
      ].join("\n")
    ],
    networks: ["cache"],
    environment: { OS_VALKEY_MEMORY_MB: "${OS_VALKEY_MEMORY_MB:-128}" },
    secrets: ["valkey_password"]
  })
}

const secretFiles = (names: ReadonlyArray<string>) =>
  Object.fromEntries(names.map((name) => [name, { file: "./secrets/" + name }]))

/**
 * Every generated stack, in the order `topology` writes them.
 * @stability unstable
 * @category topology
 * @since 0.0.1
 */
export const stacks: ReadonlyArray<Stack> = [
  {
    file: "infrastructure/portable/compose.yaml",
    target: "installer",
    note: "envoyos sets --project-directory to the private installation directory.",
    services: [postgres, provision, migrate, server, edge, https, agent, backup],
    volumes: {
      files: {},
      certificates: {},
      requests: {},
      receipts: {},
      staging: {},
      socket: {},
      reports: {},
      archive: {},
      pgdata: { name: "${PG_VOLUME:?provide the installation database volume}" }
    },
    secrets: secretFiles([
      "postgres_password",
      "runtime_password",
      "migrator_password",
      "engine_password",
      "archive_key",
      "control_key",
      "vault"
    ]),
    networks: { database: { internal: true }, application: { internal: true }, edge: {}, providers: {} }
  },
  {
    file: "infrastructure/portable/valkey.yaml",
    target: "installer",
    note: "Applied over compose.yaml when OS_VALKEY is true.",
    services: [valkey],
    extend: {
      server: {
        depends_on: { valkey: healthy },
        networks: ["cache"],
        environment: {
          CACHE_PROVIDER: "valkey",
          CACHE_ENV: "production",
          VALKEY_HOST: "valkey",
          VALKEY_PASSWORD_FILE: "/run/secrets/valkey_password"
        },
        secrets: ["valkey_password"]
      }
    },
    secrets: { valkey_password: { file: "${VALKEY_SECRET_FILE:-/run/envoyos/valkey_password}" } },
    networks: { cache: { internal: true } }
  },
  {
    file: "infrastructure/dokploy/compose.yaml",
    target: "dokploy",
    note: "Dokploy routes the public hosts to edge:8080. Only edge joins the proxy network.",
    services: [keys, postgres, provision, migrate, server, edge, collector, agent, backup],
    networks: { private: { internal: true }, application: { internal: true }, providers: {}, archive: {} },
    volumes: Object.fromEntries(
      [
        "files",
        "agent",
        "evidence",
        "providers_config",
        "provider_origin",
        "requests",
        "receipts",
        "database",
        "admin",
        "migrate",
        "runtime",
        "encryption",
        "socket",
        "staging",
        "archive",
        "reports"
      ].map((name) => [name, {}])
    )
  }
]
