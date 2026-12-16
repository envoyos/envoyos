import { readFileSync } from "node:fs"

const [project, sample] = process.argv.slice(2)
if (!/^eosperf[0-9]+$/.test(project) || !/^[a-z0-9-]+$/.test(sample)) throw Error("Expected project and sample")
const lines = (file: string) =>
  readFileSync("research/scratchpad/115/" + project + "/" + sample + "/" + file + ".txt", "utf8").trim().split("\n")
    .filter(Boolean)
const probes = new Map(
  lines("probes").map((line) => {
    const [name, n] = line.split(" ")
    return [name, Number(n)]
  })
)
const number = (x: number) => Math.round(x * 100) / 100
const tables = (file: string) => {
  const rows = new Map<string, Array<Array<number>>>()
  for (const line of lines(file)) {
    const [stamp, key, ...values] = line.split(/[ |]/)
    const group = rows.get(key) ?? []
    group.push([stamp, ...values].map(Number))
    rows.set(key, group)
  }
  return Array.from(rows, ([key, group]) => {
    const first = group[0]
    const last = group[group.length - 1]
    const delta = (i: number) => last[i] - first[i]
    const seconds = delta(0)
    if (seconds <= 0 || delta(1) < 0) throw Error("Missing samples or counter reset")
    const max = (i: number) => Math.max(...group.map((row) => row[i]))
    return file === "process" ?
      {
        name: key.slice(project.length + 1),
        seconds,
        cpuPercent: number(delta(1) / 10000 / seconds),
        peakRssMiB: number(max(3) / 1024),
        peakAnonMiB: number(max(2) / 1048576),
        schedules: delta(4),
        readMiB: number(delta(5) / 1048576),
        writeMiB: number(delta(6) / 1048576),
        probes: probes.get(key) ?? 0
      } :
      {
        database: key.startsWith("app_") ? "app" : key,
        seconds,
        calls: delta(1),
        execMs: number(delta(2)),
        maxConnections: max(3),
        maxActive: max(4)
      }
  })
}
const containers = tables("process")
const databases = tables("sql")
process.stdout.write(
  JSON.stringify(
    {
      containers,
      databases,
      cpuPercent: number(containers.reduce((n, c) => n + (c.cpuPercent ?? 0), 0)),
      calls: databases.reduce((n, d) => n + (d.calls ?? 0), 0)
    },
    null,
    2
  ) + "\n"
)
