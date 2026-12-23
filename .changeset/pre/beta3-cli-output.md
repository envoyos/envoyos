---
"@envoyos/cli": minor
---

Remote commands print a table, or `key: value` lines for one record, instead of indented JSON. Scripts that parse the output must pass `--json`, which writes compact JSON. `logs --follow --json` writes one record per line.

- A failed command prints one sentence and, where there is one, the next step to take, instead of the error tag. Pass `--debug` to print the full cause and stack.
- Exit codes say what went wrong: 2 for a bad argument or flag, 77 when the installation refused the terminal, 69 when it, a health check or the keychain did not answer, and 1 when a step such as pairing, a lockfile or a build is missing.
- The paired server now replies to the terminal as `{ command, data }`. Upgrade the CLI and the installation together.
- `logout` removes the local credential even when the server has already revoked it, and `login` says when a pairing code expired or was already used.
