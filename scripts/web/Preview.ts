/**
 * Serve an individual local app using the same source resolution as its release build.
 * @stability unstable
 * @since 0.0.1
 */
import tailwindcss from "@tailwindcss/vite"
import { defineConfig } from "vite"

export default defineConfig({
  envDir: false,
  resolve: { conditions: ["envoyos-source", "browser", "module", "development"] },
  plugins: [tailwindcss()]
})
