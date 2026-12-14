#!/usr/bin/env bash
# Sample the whole server cgroup, including its Docker readiness checks.
set -euo pipefail

container=${1:?Usage: bash scripts/dev/IdleCpu.sh SERVER_CONTAINER [SECONDS]}
seconds=${2:-60}
cpus=$(docker info --format '{{.NCPU}}')

docker exec "$container" node -e '
  const { readFileSync } = require("node:fs")
  const seconds = Number(process.argv[1])
  const cpus = Number(process.argv[2])
  if (!Number.isInteger(seconds) || seconds < 1 || seconds > 3600) {
    throw new Error("Choose an interval from 1 to 3600 seconds")
  }
  const usage = () => {
    const stat = readFileSync("/sys/fs/cgroup/cpu.stat", "utf8")
    const match = /^usage_usec (\d+)$/m.exec(stat)
    if (!match) throw new Error("Requires cgroup v2 CPU accounting")
    return Number(match[1])
  }
  const initial = usage()
  const start = process.hrtime.bigint()
  setTimeout(() => {
    const elapsed = Number(process.hrtime.bigint() - start) / 1e9
    const cores = (usage() - initial) / 1e6 / elapsed
    console.log(`${elapsed.toFixed(1)}s average, ${cores.toFixed(4)} CPU cores, ${(100 * cores / cpus).toFixed(2)}% of ${cpus} Docker host CPUs`)
  }, seconds * 1000)
' "$seconds" "$cpus"
