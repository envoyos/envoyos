/**
 * One-shot container probe. Keep the cold path independent of the application runtime.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { get } from "node:http"

const port = Number(process.env.PORT ?? 8080)
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid PORT")

// A stalled response must fail even if the peer keeps sending bytes.
process.exitCode = 1
const request = get({
  host: "127.0.0.1",
  port,
  path: "/health/ready",
  agent: false,
  signal: AbortSignal.timeout(3000)
}, (response) => {
  response.on("error", (error) => process.stderr.write(error.message + "\n"))
  response.on("end", () => {
    if (response.complete && response.statusCode === 200) process.exitCode = 0
    else process.stderr.write("Readiness failed " + response.statusCode + "\n")
  })
  response.resume()
})

request.on("error", (error) => process.stderr.write(error.message + "\n"))
