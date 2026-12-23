# Which restic snapshots to forget, one ID per line. Input: `restic snapshots --json`. Arguments: `$latest`, the
# newest complete point, and `$prior`, the last point a drill restored; both are always kept.
#
# Keep the newest 14 complete points from the last 30 days. An incomplete point (tag `incomplete`) never counts
# toward the 14, and is kept only while no complete point is newer, so hourly retries cannot push good points out.
def stamp:
  (.[0:19] + "Z" | fromdateiso8601) -
    ((capture("(?<sign>[+-])(?<hours>[0-9]{2}):(?<minutes>[0-9]{2})$") //
      { sign: "+", hours: "00", minutes: "00" }) |
      (if .sign == "-" then -1 else 1 end) * ((.hours | tonumber) * 3600 + (.minutes | tonumber) * 60));
def incomplete: (.tags // []) | index("incomplete") != null;

map(. + { at: (.time | stamp) }) | sort_by(.at) | reverse |
  (map(select(incomplete | not))) as $complete |
  ($complete[0].at // 0) as $newest |
  [$complete[0:14][] | select(.at >= now - 30 * 86400) | .id] as $kept |
  .[] |
  select(.id != $latest and .id != $prior) |
  select(if incomplete then .at < $newest else (.id | IN($kept[]) | not) end) |
  .id
