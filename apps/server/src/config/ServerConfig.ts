import { fixtureApplications } from "@envoyos/protocol/Application"
import { applications } from "./Applications.ts"

function port(name: string, value: string) {
  if (!/^[1-9]\d{0,4}$/.test(value) || Number(value) > 65535) throw new Error("Invalid " + name)
  return Number(value)
}

export function serverConfig(env: NodeJS.ProcessEnv) {
  const domain = env.ENVOYOS_DOMAIN ?? "envoyos.localhost"
  const https = port("ENVOYOS_HTTPS_PORT", env.ENVOYOS_HTTPS_PORT ?? "443")
  const revision = env.ENVOYOS_REVISION ?? "development"
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(revision)) throw new Error("Invalid ENVOYOS_REVISION")
  const role = env.ENVOYOS_ROLE ?? "all"
  if (role !== "all") throw new Error("Expected ENVOYOS_ROLE=all")
  const bind = env.ENVOYOS_BIND ?? "127.0.0.1"
  if (bind !== "127.0.0.1" && bind !== "0.0.0.0") throw new Error("Invalid ENVOYOS_BIND")
  const fixtures = env.ENVOYOS_FIXTURES ?? "false"
  if (!["true", "false"].includes(fixtures)) throw new Error("Invalid ENVOYOS_FIXTURES")
  return {
    role,
    bind,
    revision,
    domain,
    port: port("ENVOYOS_PORT", env.ENVOYOS_PORT ?? "8080"),
    suffix: https === 443 ? "" : ":" + https,
    apps: applications(
      domain,
      fixtures === "true" ? fixtureApplications(domain) : [],
      env.ENVOYOS_DISABLED?.split(",").filter(Boolean)
    )
  }
}
export type ServerConfig = ReturnType<typeof serverConfig>
