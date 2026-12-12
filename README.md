# EnvoyOS

Private application platform targeting 0.0.1. The workspace currently builds repository tooling.

## Install

Use Node.js 26.15.0 and pnpm 12.29.0. With mise, run `mise install` for Node. A recent pnpm reads the pinned package manager from `package.json`. Check `node -v` and `pnpm -v` in this directory.

```sh
pnpm install --frozen-lockfile
```

See the [toolchain](architecture/toolchain.md) for dependency decisions. Application code and local research have separate lifecycles. Follow [AGENTS.md](AGENTS.md) for research setup in a fresh clone.
