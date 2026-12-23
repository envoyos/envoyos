---
"@envoyos/sdk": patch
"@envoyos/runtime": patch
---

A job can fail with a reason its caller sees: fail the handler with `JobFailed` from `@envoyos/runtime/Worker`, and an MCP client receives the first 1 KiB of the message as a tool error, without a retry. The worker `Fail` command carries it as `message` (`Jobs.FailureMessage`).
