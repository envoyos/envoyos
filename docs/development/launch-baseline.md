# Local launch baseline, 19 December 2026

[Reproduction and timing definitions](launch.md). Platform revision `cb81eb7e`. Images: Core server `eb4436e64cf7`, web and gateway `21c387c399b0`, PostgreSQL `982950097fbc`, SeaweedFS `ac75168c58bd`, Tide beta.2 `988da82a6809` from the catalog. Chromium 160.0.8195.19. MacBook Pro (Mac15,6, Apple M3 Pro, 18 GiB) on macOS 27.2.1 with OrbStack, Docker 29.8.2, 11 logical CPUs and 8.8 GiB in the VM.

The runs ran one after another on one machine with other desktop work open. The one-minute load average stayed between 2.5 and 5.4, or 0.23 to 0.49 per logical CPU. No launch row exceeded the 0.7 limit (maximum 0.61). The four runs took 42.5 minutes of wall time including setup and cleanup. Raw files stay under `research/scratchpad/perf/` on that machine.

## Launches

Each run used 100 rounds with the scenario order shuffled per round, no Tide restarts and one unmeasured warm-up navigation per round. Times are milliseconds to the first verified action. Brackets are bootstrap 95% intervals. Every attempt passed: 1,000 rows per run with no size read failures.

| Scenario   | Attempts | p50  | p50 interval | p90  | p90 interval | p95  | Control p50 | Control p90 | Control p95 |
| ---------- | -------- | ---- | ------------ | ---- | ------------ | ---- | ----------- | ----------- | ----------- |
| cold       | 100      | 433  | 426–442      | 923  | 464–938      | 938  | 428         | 465         | 915         |
| warm       | 100      | 309  | 305–314      | 413  | 401–416      | 416  | 305         | 408         | 415         |
| home       | 100      | 236  | 231–243      | 258  | 253–269      | 269  | 235         | 267         | 275         |
| homemobile | 100      | 1566 | 1563–1573    | 1598 | 1581–1614    | 1614 | 1570        | 1600        | 1605        |
| console    | 100      | 320  | 316–323      | 364  | 345–375      | 375  | 319         | 362         | 369         |
| share      | 100      | 204  | 197–208      | 229  | 227–234      | 234  | 199         | 228         | 230         |
| burst      | 400      | 982  | 980–985      | 1012 | 1009–1019    | 1066 | 981         | 1013        | 1025        |

The first columns come from `PERF_TIMING=1` (seed in `run.json`). The control columns ran the same command without the timing preload. The p50 values agree within their intervals, so the preload adds no measurable latency at this resolution. Cold Tide has a bimodal tail: its p90 interval spans 464 to 938 ms in both runs.

Cold opens transferred these same-origin scripts and styles (medians, measured after each scenario's action): Tide 135 assets and 794,550 bytes, Home 10 assets and 574,839 bytes, Console 102 assets and 796,276 bytes, Share 4 assets and 218,455 bytes. Console made 31 API requests up to and including opening Inbox. Home made 3.

## Bundle budget

`pnpm build` now counts the landing route closure, not only the entry chunk. Compressed bytes of HTML, JS and CSS:

| App     | Entry only | With landing route | Limit   |
| ------- | ---------- | ------------------ | ------- |
| Home    | 176,595    | 549,613            | 560,606 |
| Console | 343,671    | 732,756            | 747,412 |
| Share   | 191,324    | 191,324            | 195,151 |
| UI kit  | 308,322    | 308,322            | 314,489 |

Home's figure is within 5% and Console's within 8% of the bytes a cold browser transferred.

## Idle cost

Each sample spans 603 seconds. CPU is a percentage of one logical CPU from cgroup counters read every 5 seconds outside the measured containers. Statement counts cover every role except the sampler and include transaction commands.

| Installed apps                    | Total CPU | Core CPU | Core without probes | Core probe cost | Core statements | Engine statements | App statements |
| --------------------------------- | --------- | -------- | ------------------- | --------------- | --------------- | ----------------- | -------------- |
| 0                                 | 6.72%     | 3.28%    | 2.59%               | 35 ms           | 3,823           | 1,592             | 0              |
| Tide and nine idle sample workers | 11.21%    | 5.17%    | 4.41%               | 39 ms           | 11,643          | 1,592             | 409            |

Both windows saw 118 Core and 196 PostgreSQL healthcheck probes. The ten apps add 7,820 Core statements per ten minutes over the empty install. The apps' memory, sampled as `memory.current`, had a median of 90 MiB for Tide and 41–42 MiB for each worker, 465 MiB together. Core held 161 to 166 MiB and PostgreSQL 149 to 186 MiB. PostgreSQL held 6 workspace and 3 engine connections at idle.

## Database tests

`pnpm test:database` took 57.28 s with 62 container creates before phase 01.8 shared one cluster per worker. After it took 42.98 s and 44.66 s with 15 creates, and 41.07 s at `0e61f1cc`.

## Limits

Apps were installed by the perf scripts, not the managed deployment path. They use the public transport and a 12-connection pool. Phase 01.10 is blocked, so these figures still describe that topology. The machine was not idle. Compare later runs against the intervals above, on the same machine, before claiming a gain.
