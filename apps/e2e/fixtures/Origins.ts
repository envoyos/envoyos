import { environment } from "./Environment.ts"

export const origins = {
  alpha: "https://alpha.os.localhost:" + environment.port,
  beta: "https://beta.os.localhost:" + environment.port,
  api: "https://api.os.localhost:" + environment.port
}
