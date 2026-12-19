# Local launch baseline, 16 December 2026

[Reproduction and timing definitions](launch.md). Core checkout `bdf94d2`, Core image `c1b2ec38913b`, web `3a89c408cb99`, Tide beta.2 `988da82a6809`, Chromium 160.0.8195.19. The local Docker VM had 11 logical CPUs and 8.8 GiB. Projects shared the machine. The owner had one empty Tide account. Other workloads ran during parts of the samples.

## Launches

Each series used the same scenario order and restarted Tide before each round. Each time includes the first verified action or the expected access refusal. All times are milliseconds. Use the variation between runs when judging later changes.

| Scenario  | Attempts per run | First p50 | First p95 | Repeat p50 | Repeat p95 |
| --------- | ---------------- | --------- | --------- | ---------- | ---------- |
| cold      | 30               | 453       | 969       | 465        | 961        |
| warm      | 30               | 231       | 240       | 234        | 361        |
| reload    | 30               | 314       | 421       | 320        | 913        |
| home      | 30               | 270       | 297       | 274        | 359        |
| warmhome  | 30               | 169       | 236       | 172        | 216        |
| dock      | 30               | 479       | 980       | 476        | 1003       |
| console   | 30               | 292       | 370       | 302        | 432        |
| share     | 30               | 193       | 220       | 194        | 222        |
| expired   | 30               | 123       | 135       | 124        | 138        |
| signedout | 30               | 124       | 136       | 125        | 135        |
| denied    | 30               | 151       | 211       | 149        | 201        |
| delayed   | 30               | 2605      | 2623      | 2601       | 2624       |
| mobile    | 30               | 3293      | 3374      | 3290       | 3352       |
| burst     | 120              | 982       | 1547      | 993        | 1504       |

Both runs passed all 510 checks each, including expected access refusals. Warm Home, warm Tide and cold Tide met the local desktop goals in both runs. Hard reload varied most, from 421 to 913 ms at p95. Warm Tide varied by 121 ms. Treat changes within that variation as inconclusive until more runs establish a tighter range. The uninstrumented control passed 90 checks with p95 of 202 ms for warm Home, 321 ms for warm Tide and 953 ms for cold Tide. It ran without process restarts, so it does not isolate instrumentation cost.

## Where time went

1. **Mobile delivery and startup.** An emulated cold phone spent a median 1,226 ms reaching first contentful paint and 2,928 ms reaching account content in the first series. In a separate desktop cache check, 30 cold loads transferred a median 2,270,113 bytes across 135 scripts and styles. A warm reopen reused 113 from cache and transferred 233,320 bytes. Check the initial module graph and compression before changing SQL.
2. **Console waits for diagnostics.** Holding the errors endpoint for two seconds delayed the System health panel even though navigation was visible. With interception and no extra delay, the median Inbox action took 312 ms across 30 trials. Let each optional panel load independently.
3. **Concurrent sessions.** Four cold browser contexts opened the same account together. A separate run with an unreachable export sink and object storage traffic reached 1,984 ms p95 across 120 concurrent launches. All 240 attempts across its five scenarios passed. Its combined workload cannot isolate the cost of export failures.
4. **Idle worker traffic.** Nine more idle workers added 63,665 PostgreSQL calls over ten minutes. Tide's application database stayed at 409 calls. Investigate Core's worker claim and installation checks before increasing application pool sizes.

### One cold launch

In the first series, round two, the desktop browser got document headers around 11 ms and started the session request at 80 ms. First paint arrived at 109 ms. Preferences started at 131 ms. The account overview began at 148 ms and took 114 ms to reach headers. The gateway measured 112 ms upstream. Tide accounted for 31 ms including 9 ms in the grant check, 5 ms of pool acquisition and 14 ms in SQL. The remaining gateway time includes transport and scheduling. It cannot be assigned to SQL. The account appeared at 348 ms and People opened at 453 ms.

### Idle cost

Superseded. These rows sampled PID 1 inside each container once a minute, missed PostgreSQL backends and counted no wake-ups soundly. The schedule figures (18,202 to 111,090) have no valid meaning. Use the cgroup sampler in [launch.md](launch.md) for new figures.

Each row spans 600 seconds. CPU is a percentage of one logical CPU. Schedules count PID 1 runs across containers. Each run recorded 197 PostgreSQL probes and 118 Core probes. Database calls include transaction control. The four-session run also included two 16 MiB signed uploads and an unavailable telemetry sink.

| Installed apps                | Total CPU | Core CPU | Database calls | PID 1 schedules |
| ----------------------------- | --------- | -------- | -------------- | --------------- |
| 0                             | 4.37%     | 2.26%    | 4,904          | 18,202          |
| Tide                          | 7.43%     | 4.33%    | 20,476         | 38,072          |
| Tide and nine worker fixtures | 15.20%    | 9.01%    | 84,141         | 111,090         |
| Tide under load               | 28.64%    | 8.80%    | 43,636         | 161,882         |

### Limits

An initial continuous run using one Tide session hit HTTP 429. Six of the 76 recorded attempts failed before the run stopped. Four failed attempts captured a 429 during measurement. Two failed during warm-up. A reload also reached People despite a 429 on another request. The two controlled series use a fresh process each round. They measure launch latency separately from sustained usage limits.

The local synthetic runs establish a reference for future work. No controlled external route, real phone or populated personal dataset was available. These numbers cannot explain a former VPS deployment by themselves.
