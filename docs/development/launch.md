# Measure launch time and idle cost

See the [current baseline](launch-baseline.md) for results and limitations.

Run this on a quiet development machine with a local Docker socket, cgroup v2, Bash, OpenSSL, jq, uuidgen, curl with AWS signing, and the workspace dependencies. The benchmark uses Chromium and an isolated HTTPS gateway bound to loopback. Never point it at an existing installation. No production credentials, DNS, X account, external models or delivery services are needed.

## Build and run

Run from the workspace root. Build once for a revision. Choose an unused project name and port for each installation.

```sh
pnpm --filter @envoyos/e2e exec playwright install chromium --only-shell
docker build -t envoyos-perf-server -f infrastructure/server.Dockerfile .
docker build -t envoyos-perf-web -f infrastructure/portable/web.Dockerfile .
docker build -t envoyos-perf-maintenance -f infrastructure/maintenance/Dockerfile .
export PERF_PROJECT=eosperf201 PERF_PORT=43201
PERF_TIMING=1 bash scripts/perf/stack.sh setup 1
PERF_RESTART=1 pnpm perf:launch first 100
PERF_RESTART=1 pnpm perf:launch repeat 100
bash scripts/perf/stack.sh restart
pnpm perf:launch recovery 1 cold warmhome console share
bash scripts/perf/stack.sh clean
```

Setup enrolls a synthetic owner with a virtual passkey. It seeds Core's installation registry, creates a restricted Tide database in the shared PostgreSQL instance and runs the catalog image's migrations. The first browser run signs in to Tide and seeds one account with no captures and a single shared text item. This bypasses the installer. The proof covers real browser authentication, grants, SQL and application actions. The guest link lasts one hour.

Set `PERF_CATALOG` to a locally signed Tide release file and `PERF_TIDE_IMAGE` to its matching image to test an unpublished candidate. The fixture uses the declared extension ID and creates a disposable audit salt.

Use `PERF_SERVER`, `PERF_WEB` and `PERF_MAINTENANCE` at setup to select existing image tags. Record the source revision of those images separately when it differs from the checkout. Image IDs in the manifest identify the exact builds. The server has two CPUs and 1 GiB, each app one CPU and 512 MiB. The other containers share the Docker host. The lab raises Core read and installed request limits to 6,000 per minute.

The optional Node preload instruments only these test containers. It checks specific source expressions in the compiled services and PostgreSQL driver. Recheck the hooks after dependency upgrades. Omit `PERF_TIMING` for an uninstrumented control. With `PERF_OUTAGE=1` at setup the export target is a closed loopback port. The default uses local history.

`perf:launch` takes a run name, 1–500 rounds (default 100) and optional scenario names. Each round uses fresh browser contexts and shuffles the scenario order with `PERF_SEED`. Each row records its position as `order`. With `PERF_RESTART=1` the runner restarts Tide before each round, waits for readiness, then uses the same owner session. The restart itself is outside the measurements. Only the first trial of the round records `server: "restarted"`. Otherwise each round gets a distinct synthetic Tide session for the same owner and one unmeasured navigation warms the server, so `cold` measures a cold browser against a warm server. Use `PERF_INTERVAL=20000` to space round starts by at least 20 seconds on average. Avoid running repeated share tests faster than 30 redemptions per minute. Run builds in alternating order when comparing changes.

## Reproduce the baseline

Use a fresh project for each run and let setup settle for a minute.

```sh
PERF_PROJECT=eosperf2 PERF_PORT=43302 bash scripts/perf/stack.sh setup 0
PERF_PROJECT=eosperf2 bash scripts/perf/sample.sh idle 600
PERF_PROJECT=eosperf2 bash scripts/perf/stack.sh clean
PERF_PROJECT=eosperf3 PERF_PORT=43303 bash scripts/perf/stack.sh setup 10
PERF_PROJECT=eosperf3 bash scripts/perf/sample.sh idle 600
PERF_PROJECT=eosperf3 bash scripts/perf/stack.sh clean
PERF_PROJECT=eosperf4 PERF_PORT=43304 PERF_TIMING=1 bash scripts/perf/stack.sh setup 1
PERF_PROJECT=eosperf4 pnpm perf:launch baseline-timing1 100 cold warm home homemobile console share burst
PERF_PROJECT=eosperf4 bash scripts/perf/stack.sh clean
PERF_PROJECT=eosperf5 PERF_PORT=43305 bash scripts/perf/stack.sh setup 1
PERF_PROJECT=eosperf5 pnpm perf:launch baseline-timing0 100 cold warm home homemobile console share burst
PERF_PROJECT=eosperf5 bash scripts/perf/stack.sh clean
pnpm build
```

## What counts as a launch

Times are milliseconds from navigation or the Home dock click. Paint is Chromium's first contentful paint when available. Navigation and content record when Playwright first observes the relevant control and content. Action includes the click and the expected response. A quick failure page never qualifies as a working app.

| Scenarios                     | Starting state and completion                                                                                                                                                     |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| cold, warm, reload            | Tide in an empty browser cache, reopened in the same context, or reloaded with cache disabled. Wait for the account, click its waiting count and verify the People heading.       |
| home, warmhome                | Fresh or primed Home. Wait for Tide in the dock and find it in Applications.                                                                                                      |
| dock                          | Click Tide from an authenticated Home desktop and open People.                                                                                                                    |
| console, intercepted, delayed | Wait for System health and open Inbox. The last two open diagnostics first and intercept the errors request with zero or 2,000 ms added delay.                                    |
| mobile, homemobile            | Cold Tide or the Home flow with 390 × 844 touch emulation, 4× CPU slowdown relative to the host, 70 ms latency, 10 Mbps down and 2 Mbps up. Desktop is 1440 × 900 on local HTTPS. |
| burst                         | Four independent session families for the same owner open Tide together. Each attempt counts separately.                                                                          |
| share, denied                 | Open the item as a visitor and verify its text, or change the secret and require a refusal and the error message.                                                                 |
| expired, signedout            | An expired family or no cookie must yield a session 401 and the sign-in link. The expected terminal state is timed separately from successful launches.                           |

Nearest-rank p50 and p90 include failures as unbounded durations. Each comes with a bootstrap 95% interval from 1,000 resamples seeded by `PERF_SEED`. p95 is reported only from 100 attempts. A null percentile means the rank has no successful bound or too few attempts. Each row records `hostLoad`, the one-minute load average per logical CPU at its start, and `browserCpuMs`, the CPU time of all browser processes during the trial. Burst trials share that figure. The summary counts rows with `hostLoad` above 0.7 as `loaded`. Discard or repeat runs with many loaded rows. Response sizes are awaited before the context closes. `sizeFailures` counts the entries whose size could not be read. Check the expected row count before using any interrupted run. A step times out after six seconds. Compare repeated runs before claiming a gain. The initial desktop p95 goals are 300 ms for warm Home, 500 ms for warm Tide and 1,500 ms for cold Tide.

Home and Console report `envoyos.frame`, `envoyos.navigation` and `envoyos.useful` in milliseconds from the document time origin. These mark public frame insertion, authorized navigation and the first usable screen. The browser runner measures the completed action separately. See [app bootstrap](bootstrap.md).

Each JSONL row contains up to 256 response observations and an overflow count. The path allowlist discards identifiers, searches and fragments. A new random ID connects each instrumented response to its timings. Resource counts and transfer bytes cover completed same-origin JS and CSS. A cached resource has decoded bytes and zero transfer size.

- `at` is request start relative to launch. `ttfb` is time to response headers. `edge` measures gateway upstream latency. `server` runs from Node request dispatch to writing headers. The difference includes transport and scheduling.
- `admit` measures Core admission. Core refuses a full permit pool immediately. There is no waiting queue there. `grant` measures Tide's owner check including its issuer round trip.
- `pool` measures checkout or reservation. `sql` sums client query durations, including network time. `encode` covers JSON body stringification. These intervals can overlap. Missing fields mean unobserved work. Never sum them to infer wall time.

## Idle and load

Repeat with fresh projects and setup counts 0, 1 and 10. Zero counts installed apps only. Ten means one Tide and nine independent two-slot SDK workers without databases, HTTP servers or periodic jobs. The fixture runs the stock Core and PostgreSQL probes. It omits the host agent and application health probes.

```sh
export PERF_PROJECT=eosperf202 PERF_PORT=43202
bash scripts/perf/stack.sh setup 10
bash scripts/perf/sample.sh idle 600
bash scripts/perf/stack.sh clean
```

To compare worker capacity, repeat setup with `PERF_CAPACITY=4` for the nine sample workers. Tide sets its own capacity in its application entry point. Use a Tide image built with the matching runtime and SDK. Compare the extra SQL calls over the one-app control and confirm every worker stays connected throughout. The sample task completes in about 20 ms. A synthetic weekly trigger holds it for 60 seconds to exercise recovery.

For the load run, set up one Tide with an unavailable sink. This runs a direct signed 16 MiB upload to the private object store alongside the browser workload. It measures shared resource contention without the upload UI.

```sh
export PERF_PROJECT=eosperf203 PERF_PORT=43203
PERF_OUTAGE=1 PERF_TIMING=1 bash scripts/perf/stack.sh setup 1
bash scripts/perf/sample.sh loaded 600 & sampler=$!
bash scripts/perf/upload.sh & upload=$!
PERF_INTERVAL=19500 pnpm perf:launch loaded 30 burst cold warm warmhome console
wait "$upload"
wait "$sampler"
bash scripts/perf/stack.sh clean
```

`sample.sh` starts a separate sampler container with the host cgroup tree mounted read-only. Every 5 seconds it reads each container's `cpu.stat`, `memory.current`, `memory.peak`, `anon` from `memory.stat` and `io.stat` from outside that container. A single `psql` session as the `perf_sampler` role reads `pg_stat_statements` per database and role and `pg_stat_activity` per database every 5 seconds. Only `perf_sampler` is excluded, so the fixture's own `postgres` queries count. The sampler is labelled `envoyos.perf=$PERF_PROJECT` and is never measured. Its own CPU and its PostgreSQL session are outside the figures.

Before the window, the sampler runs Core's healthcheck 20 times and subtracts Core's CPU over an equally long quiet interval. `probeCpuMs` is the cost of one probe. `cpuPercentExcludingProbes` removes the probes counted from Docker events during the window.

`summary.json` reports per container `cpuPercent` of one logical CPU, `memoryCurrentMiB` min, p50 and max, `memoryPeakMiB` (the cgroup's high-water mark since the container started), `anonMiB` max, `readMiB`, `writeMiB` and `probes`. It reports `calls` and `execMs` per database and role, and connections (min, p50, max) and active connections (p50, max) per database. Statement counts include transaction commands. A counter that decreases fails the report.

## Evidence and cleanup

Every script reads its settings through Effect Config. `PERF_PROJECT` must be `eosperf` followed by digits. `PERF_DIR` defaults to `research/scratchpad/perf/$PERF_PROJECT`. `PERF_INTERVAL` takes 0–60,000 ms. `PERF_SEED` defaults to a random integer and is recorded in the run manifest.

Each launch run writes `runs/<UTC time>-<revision>-<name>/` under `PERF_DIR` with `run.json`, `trials.jsonl` and, when it finishes, `trials.sha256`. Each idle sample writes `samples/<UTC time>-<revision>-<name>/` with the raw counters and `summary.json`. Run `pnpm perf:idle <sample directory>` to rebuild a summary. A run never reuses a directory. Keep the directory private. Only share the sanitized run manifest and JSONL or the aggregate resource report. Never share the entire folder. The env file, key, browser state and seed contain disposable credentials.

After a failed run, use the same project ID and run `bash scripts/perf/stack.sh clean`. This removes that project's containers, volumes and credentials while preserving measurements. Use a new name for the next run. No benchmark changes the shipped server or Tide image.

## Asset delivery

Build Core and the Tide candidate with matching runtime support. Set `PERF_TIDE_IMAGE` to the local image before setup. After setup with one app, run `node apps/e2e/perf/assets.ts`. It opens Home and Tide Calendar twice with normal Chromium caching in light desktop and dark phone contexts. Each JSON line contains the release, public file paths, start times and transfer bytes. Repeated code, fonts and images must have zero transfer. A first visit to another route can still fetch new chunks.

The benchmark gateway logs status, encoded body size, cache policy, encoding and build ID for static requests. It drops request and response headers, paths and cookies. Browser transfer size includes HTTP overhead. Use the browser waterfall for cache hits because the edge never sees them.

| Route                                            | Policy                                                         |
| ------------------------------------------------ | -------------------------------------------------------------- |
| HTML, web manifests and unversioned icons        | Revalidate with an ETag                                        |
| Verified Vite output                             | Public, immutable for one year                                 |
| Configured local artwork                         | One day for its current content revision, otherwise revalidate |
| Sign-in, session, redemption and private objects | No shared reuse                                                |
| Missing asset                                    | 404, never the document                                        |

Caddy negotiates gzip for buffered text and SVG. It passes ranges, live streams, fonts and compressed images through. The release ID identifies the static build. Changing an installation icon changes its URL independently.

## Verify durable schedules

Use a fresh project and set `PERF_TIDE_IMAGE` to a local Tide image built with this runtime. The fixture uses its Node dependencies and starts a single-slot sample worker. It seeds a test installation directly in the isolated database. No notification is sent.

```sh
bash scripts/perf/stack.sh setup 0
bash scripts/perf/timers.sh
```

After `sample.setup` completes, restart both processes with `docker restart "$PERF_PROJECT-timers" "$PERF_PROJECT-server-1"`. Check Schedules in Console after two minutes. The reminder should have one completed run at revision 2. Compare its scheduled time with the Kolkata quiet-hours deadline in the setup output. Cleanup runs every minute. Restart again and confirm the reminder stays at one run. Finish with `bash scripts/perf/stack.sh clean`.

## Workflow crash drill

Use the local images and variables above with a fresh project. Set `PERF_TIDE_IMAGE` to an app image with Node, Effect and the matching EnvoyOS runtime installed under `/app/server`. The drill runs its own fixture in that image. It needs no Tide account or external provider.

```sh
bash scripts/perf/stack.sh setup 0
bash scripts/perf/receipts.sh
node apps/e2e/perf/receipts.ts
bash scripts/perf/stack.sh clean
```

The first two containers must exit 137 after the domain commit and after Core accepts the delivery. Docker restarts a third container after it finishes two batches. Allow up to two minutes for lease recovery. The simulated receiver records a send and loses its reply. Chromium verifies the paused run, confirms delivery through Console and checks the completed output. Expect one document, two delivery attempts, one run, two batches and one send. Run cleanup even if the checks fail.
