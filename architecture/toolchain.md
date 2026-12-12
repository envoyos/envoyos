# Toolchain for EnvoyOS 0.0.1

Use the stable Node release in `.node-version`. Keep the mise pin in `.tool-versions` and the engine in `package.json` identical. The package manager field selects pnpm. Use exact package versions and a frozen lockfile. Only shared versions belong in the workspace catalog.

| Component                               | Selected release | Responsibility                           |
| --------------------------------------- | ---------------- | ---------------------------------------- |
| Node.js                                 | 26.15.0          | Run ESM and erasable TypeScript          |
| pnpm                                    | 12.29.0          | Install workspace dependencies           |
| TypeScript                              | 7.0.2            | Build declarations and JavaScript        |
| Effect, platform-node and Effect Vitest | 4.2.1            | Run commands and test observable results |
| Effect tsgo                             | 0.77.1           | Report Effect diagnostics                |
| Vitest and Vite                         | 5.1.2 and 8.4.2  | Run tests and resolve browser imports    |

The compatibility probe compiled and ran an Effect service on Node with Effect SQL PostgreSQL 4.2.1 and the PostgreSQL schema entry of Drizzle 0.45.4. Stable Drizzle 0.45.4 does not export `drizzle-orm/effect-postgres`. Resolve that adapter choice when database work begins. Avoid parallel connection pools. Database and UI candidates stay outside runtime dependencies until a product uses them.

Review stable versions together before each dependency update. Check the peer graph, run a frozen install on a clean checkout and execute the built command. A private workspace package uses the `@envoyos` scope. No registry publication is required.

Vite 8.4.2 bundled the browser probe with React 19.3.1 and Effect Atom React 4.2.1. Vite warned that bundling could discard client directives. Verify the server rendering boundary when the first frontend adopts SSR.

The Linux verification build uses the same Node release. Its source archive has no Git metadata. The install step patches the compiler in either environment and installs hooks only in a checkout.
