import { once } from "node:events"
import { createServer, request } from "node:http"
import type { AddressInfo } from "node:net"
import { serverConfig } from "../../src/config/ServerConfig.ts"
import { ingress } from "../../src/platform/http/Ingress.ts"
import { domain } from "../fixtures/Applications.ts"

export async function http() {
  const config = serverConfig({ ENVOYOS_DOMAIN: domain, ENVOYOS_FIXTURES: "true" })
  const server = createServer(ingress(config, () => Promise.resolve(new Response("accepted"))))
  server.listen(0, "127.0.0.1")
  await once(server, "listening")
  const { port } = server.address() as AddressInfo
  return {
    close: () => server.close(),
    send: (host: string, origin: string, path: string, method = "GET", body?: string) =>
      new Promise<{ status: number | undefined; allow: string | undefined }>((resolve, reject) => {
        const client = request(
          { hostname: "127.0.0.1", port, path, method, headers: { Host: host, Origin: origin } },
          (res) => {
            res.resume()
            res.once(
              "end",
              () => resolve({ status: res.statusCode, allow: res.headers["access-control-allow-origin"] })
            )
          }
        )
        client.once("error", reject)
        client.end(body)
      })
  }
}
