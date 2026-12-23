---
"@envoyos/api": minor
---

Agent run history (`/system/agents/runs` and each app's `/agents/runs`), MCP sessions and MCP invocations now return a page of 100 with a `before` cursor instead of a capped array.
