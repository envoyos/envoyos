import tailwindcss from "@tailwindcss/vite"
import viteReact from "@vitejs/plugin-react"
import { defineConfig } from "vite"

export default defineConfig(({ mode }) => ({
  base: mode === "artifact" ? "./" : "/",
  resolve: { tsconfigPaths: true },
  plugins: [tailwindcss(), viteReact()]
}))
