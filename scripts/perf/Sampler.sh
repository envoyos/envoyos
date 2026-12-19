#!/bin/sh
# Runs in the sampler container with the host cgroup tree mounted read-only. It reads each measured container's
# counters from outside that container, so sampling never charges the containers it measures.
set -eu

cgroup() {
  for path in "/sys/fs/cgroup/docker/$1" "/sys/fs/cgroup/system.slice/docker-$1.scope"; do
    if [ -d "$path" ]; then
      echo "$path"
      return
    fi
  done
  echo "No cgroup for container $1" >&2
  exit 1
}

# One line per container: stamp name usage_usec memory.current memory.peak anon rbytes wbytes
counters() {
  path=$(cgroup "$2")
  printf '%s %s %s %s %s %s %s\n' "$1" "$3" \
    "$(awk '$1 == "usage_usec" {print $2}' "$path/cpu.stat")" \
    "$(cat "$path/memory.current")" \
    "$(cat "$path/memory.peak")" \
    "$(awk '$1 == "anon" {print $2}' "$path/memory.stat")" \
    "$(awk '{for (i = 2; i <= NF; i++) {split($i, a, "="); s[a[1]] += a[2]}} END {print s["rbytes"] + 0, s["wbytes"] + 0}' "$path/io.stat")"
}

# Statement counters per database and role, and connections per database. Only the sampler's own role is excluded.
query="SELECT 'statements', extract(epoch FROM now())::bigint, d.datname, r.rolname, sum(s.calls),
    round(sum(s.total_exec_time)::numeric, 3)
  FROM public.pg_stat_statements s JOIN pg_database d ON d.oid = s.dbid JOIN pg_roles r ON r.oid = s.userid
  WHERE r.rolname <> 'perf_sampler' GROUP BY d.datname, r.rolname
UNION ALL
SELECT 'connections', extract(epoch FROM now())::bigint, d.datname, '-',
    count(a.pid), count(a.pid) FILTER (WHERE a.state = 'active')
  FROM pg_database d LEFT JOIN pg_stat_activity a ON a.datid = d.oid AND a.usename <> 'perf_sampler'
  WHERE NOT d.datistemplate AND d.datallowconn GROUP BY d.datname"

case "$1" in
  usage)
    awk '$1 == "usage_usec" {print $2}' "$(cgroup "$2")/cpu.stat"
    ;;
  watch)
    seconds=$2
    shift 2
    for target in "$@"; do cgroup "${target#*=}" > /dev/null; done
    printf '%s\n\\watch i=5 c=%s\n' "$query" $((seconds / 5 + 1)) |
      psql -XAtq -F ' ' -v ON_ERROR_STOP=1 > /out/database.txt &
    database=$!
    start=$(date +%s)
    while :; do
      now=$(date +%s)
      for target in "$@"; do counters "$now" "${target#*=}" "${target%%=*}" >> /out/cgroups.txt; done
      if [ $((now - start)) -ge "$seconds" ]; then break; fi
      sleep 5
    done
    wait "$database"
    ;;
  *)
    exit 2
    ;;
esac
