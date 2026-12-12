# EnvoyOS

Private application platform targeting 0.0.1. The workspace currently builds repository tooling.

## Install

Use Node.js 26.15.0 and pnpm 12.29.0. With mise, run `mise install` for Node. A recent pnpm reads the pinned package manager from `package.json`. Check `node -v` and `pnpm -v` in this directory.

```sh
pnpm install --frozen-lockfile
```

See the [toolchain](architecture/toolchain.md) for dependency decisions. Application code and local research have separate lifecycles. Follow [AGENTS.md](AGENTS.md) for research setup in a fresh clone.

## Check a change

Run `pnpm check` for formatting, lint, Effect type diagnostics, workspace imports and tests. Run `pnpm build` to emit JavaScript and declarations. Use `pnpm format` to rewrite changed files and `pnpm test:watch` for focused work. Run `pnpm run prepare` to reinstall local Git hooks and the compiler patch if install scripts were disabled.

Use `node scripts/bin.ts --help` from the repository root. The compiled equivalent is `node scripts/dist/bin.js --help`. The import check parses TypeScript with Oxc. Use explicit relative imports with extensions and workspace packages with source entries under `src/`. It checks static imports, re-exports and literal dynamic imports. Computed imports and custom resolution aliases are outside that check.

See [CI](docs/ci.md) for workflow coverage, cache ownership and timing reports.
