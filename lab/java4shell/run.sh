#!/usr/bin/env bash
# run.sh — bounded local A/B runner for the Java4Shell Base64 intrinsic probe.
#
# Behavior:
#   * uses only the operator-provided JAVA_BIN launcher;
#   * runs the fixed probe source exactly twice in two separate JVM processes
#     (normal, then mitigated with -XX:-UseBASE64Intrinsics as the negative
#     control), one attempt per mode, no retries, no concurrency;
#   * enforces a per-run timeout and a private temporary directory that is
#     always removed on exit;
#   * accepts no target, host, URL, payload, or any other argument.
#
# It never downloads a runtime, never opens a connection, and never equates
# non-reproduction with safety: a non-reproducing normal run is inconclusive.
#
# Exit codes:
#   0  reproduced + controlled: bounded OOB write observed in the normal run
#      AND the mitigated control run stayed clean (changed == 0)
#   2  inconclusive: normal run did not reproduce (unsupported CPU, patched
#      runtime, insufficient JIT warmup), or a probe run timed out / exited
#      unexpectedly; NOT evidence of safety
#   3  environment/usage error: missing JAVA_BIN, unexpected arguments,
#      missing probe source, compilation failure, probe-reported error
#   4  control failure: probe output diverged from the JSONL/exit-code
#      contract, the probe observed an unexpected write shape (overrun beyond
#      the 64-byte window, partial oracle, prefix contamination), or the
#      mitigation control did not behave as required
set -u
umask 077

RUNNER_SCHEMA="java4shell-runner/1"
PROBE_SCHEMA="java4shell-probe/1"
PROBE_TIMEOUT_SECONDS=120

emit_error_summary() {
  printf '{"schema":"%s","status":"error","limitations":["environment-or-usage-error","local-runtime-only","non-reproduction-is-not-proof-of-safety"]}\n' \
    "$RUNNER_SCHEMA"
}

fail_env() {
  echo "run.sh: $1" >&2
  emit_error_summary
  exit 3
}

[ "$#" -eq 0 ] || fail_env "no arguments are accepted (no target, host or payload); set JAVA_BIN only"
[ -n "${JAVA_BIN:-}" ] || fail_env "JAVA_BIN is not set; point it at a local java launcher"
[ -x "$JAVA_BIN" ] || fail_env "JAVA_BIN is not executable: $JAVA_BIN"
command -v timeout >/dev/null 2>&1 || fail_env "timeout(1) is required"
command -v mktemp >/dev/null 2>&1 || fail_env "mktemp(1) is required"

SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "${BASH_SOURCE[0]:-$0}")" && pwd)"
SOURCE_FILE="$SCRIPT_DIR/Base64BoundedProbe.java"
[ -f "$SOURCE_FILE" ] || fail_env "probe source missing: $SOURCE_FILE"

WORK_DIR="$(mktemp -d "${TMPDIR:-/tmp}/java4shell.XXXXXXXXXX")" || fail_env "cannot create private temporary directory"
cleanup() {
  rc=$?
  if [ -n "${WORK_DIR:-}" ] && [ -d "$WORK_DIR" ]; then
    rm -rf -- "$WORK_DIR" || echo "run.sh: cleanup failed for $WORK_DIR" >&2
  fi
  exit "$rc"
}
trap cleanup EXIT

JAVAC_BIN=""
if [ -x "$(dirname -- "$JAVA_BIN")/javac" ]; then
  JAVAC_BIN="$(dirname -- "$JAVA_BIN")/javac"
elif command -v javac >/dev/null 2>&1; then
  JAVAC_BIN="$(command -v javac)"
fi

if [ -n "$JAVAC_BIN" ]; then
  mkdir -p "$WORK_DIR/classes"
  timeout "$PROBE_TIMEOUT_SECONDS" "$JAVAC_BIN" -d "$WORK_DIR/classes" "$SOURCE_FILE" \
    || fail_env "javac compilation failed (see errors above)"
fi

run_probe() {
  # $1 = fixed mode label: normal | mitigated (no other value is ever passed)
  mode="$1"
  out="$WORK_DIR/$mode.jsonl"
  err="$WORK_DIR/$mode.stderr"
  intrinsic_flag=""
  if [ "$mode" = "mitigated" ]; then
    intrinsic_flag="-XX:-UseBASE64Intrinsics"
  fi
  if [ -n "$JAVAC_BIN" ]; then
    # shellcheck disable=SC2086 # fixed literal flag, intentionally word-split
    timeout "$PROBE_TIMEOUT_SECONDS" "$JAVA_BIN" $intrinsic_flag \
      -cp "$WORK_DIR/classes" Base64BoundedProbe "$mode" >"$out" 2>"$err"
  else
    # Single-file source launch (JEP 330): no class file ever touches the tree.
    # shellcheck disable=SC2086 # fixed literal flag, intentionally word-split
    timeout "$PROBE_TIMEOUT_SECONDS" "$JAVA_BIN" $intrinsic_flag \
      "$SOURCE_FILE" "$mode" >"$out" 2>"$err"
  fi
  return $?
}

probe_json_valid() {
  file="$WORK_DIR/$1.jsonl"
  [ -s "$file" ] || return 1
  [ "$(wc -l < "$file")" -eq 1 ] || return 1
  grep -qF "\"schema\":\"$PROBE_SCHEMA\"" "$file" || return 1
  for field in mode runtime arch status changed first last limitations; do
    grep -qF "\"$field\":" "$file" || return 1
  done
  return 0
}

probe_field_int() {
  sed -n "s/.*\"$2\":\\(-\\?[0-9][0-9]*\\).*/\\1/p" "$WORK_DIR/$1.jsonl"
}

emit_summary() {
  # $1 status, $2 mitigation label or "-", $3 extra limitation or "-"
  mitigation_part=""
  if [ "$2" != "-" ]; then
    mitigation_part=",\"mitigation\":\"$2\""
  fi
  extra_part=""
  if [ "$3" != "-" ]; then
    extra_part=",\"$3\""
  fi
  printf '{"schema":"%s","status":"%s","normal_exit":%d,"mitigated_exit":%d%s,"limitations":["local-runtime-only","non-reproduction-is-not-proof-of-safety"%s]}\n' \
    "$RUNNER_SCHEMA" "$1" "$NORMAL_RC" "$MITIGATED_RC" "$mitigation_part" "$extra_part"
}

control_failed() {
  echo "run.sh: control failure: $1" >&2
  emit_summary "control_failed" "-" "$2"
  exit 4
}

run_probe normal
NORMAL_RC=$?
run_probe mitigated
MITIGATED_RC=$?

# Probe-reported error (exit 3) is an environment/usage class failure.
if [ "$NORMAL_RC" -eq 3 ] || [ "$MITIGATED_RC" -eq 3 ]; then
  echo "run.sh: probe reported an error (normal=$NORMAL_RC mitigated=$MITIGATED_RC)" >&2
  emit_error_summary
  exit 3
fi

# Timeout or kill: per the design, mark inconclusive, never an error verdict.
if [ "$NORMAL_RC" -eq 124 ] || [ "$NORMAL_RC" -eq 137 ] \
  || [ "$MITIGATED_RC" -eq 124 ] || [ "$MITIGATED_RC" -eq 137 ]; then
  echo "run.sh: probe timed out or was killed (normal=$NORMAL_RC mitigated=$MITIGATED_RC)" >&2
  emit_summary "inconclusive" "-" "probe-timeout"
  exit 2
fi

# Launcher-level failure (rc 1: bad launcher, bad flag, source compile error):
# environment/usage class, never a probe observation.
if [ "$NORMAL_RC" -eq 1 ] || [ "$MITIGATED_RC" -eq 1 ]; then
  echo "run.sh: java launcher failed (normal=$NORMAL_RC mitigated=$MITIGATED_RC)" >&2
  [ -s "$WORK_DIR/normal.stderr" ] && cat "$WORK_DIR/normal.stderr" >&2
  [ -s "$WORK_DIR/mitigated.stderr" ] && cat "$WORK_DIR/mitigated.stderr" >&2
  emit_error_summary
  exit 3
fi

# Any other unexpected exit (e.g. JVM crash): unexpected behavior is
# inconclusive, never a finding and never proof of safety.
if { [ "$NORMAL_RC" -ne 0 ] && [ "$NORMAL_RC" -ne 2 ]; } \
  || { [ "$MITIGATED_RC" -ne 0 ] && [ "$MITIGATED_RC" -ne 2 ]; }; then
  echo "run.sh: unexpected probe exit (normal=$NORMAL_RC mitigated=$MITIGATED_RC)" >&2
  emit_summary "inconclusive" "-" "unexpected-probe-exit"
  exit 2
fi

# JSONL contract validation; divergence from the contract is a control failure.
probe_json_valid normal || control_failed "invalid probe JSONL in normal mode" "invalid-probe-jsonl"
probe_json_valid mitigated || control_failed "invalid probe JSONL in mitigated mode" "invalid-probe-jsonl"

# Probe-observed anomaly: an unexpected write shape (overrun beyond the
# 64-byte window, partial oracle window, prefix contamination) is a control
# failure — never an ordinary not_reproduced and never a finding.
if grep -qF '"status":"unexpected"' "$WORK_DIR/normal.jsonl" "$WORK_DIR/mitigated.jsonl"; then
  control_failed "probe observed an unexpected write shape" "unexpected-write-shape"
fi

cat "$WORK_DIR/normal.jsonl"
cat "$WORK_DIR/mitigated.jsonl"

# Exit-code/JSON coherence per mode.
if [ "$NORMAL_RC" -eq 0 ]; then
  grep -qF '"status":"reproduced"' "$WORK_DIR/normal.jsonl" \
    || control_failed "normal exit 0 without reproduced status" "status-exit-divergence"
  [ "$(probe_field_int normal changed)" = "62" ] \
    || control_failed "normal reproduced without the exact 62-byte oracle" "oracle-divergence"
else
  grep -qF '"status":"not_reproduced"' "$WORK_DIR/normal.jsonl" \
    || control_failed "normal exit 2 without not_reproduced status" "status-exit-divergence"
fi
if [ "$MITIGATED_RC" -eq 0 ]; then
  grep -qF '"status":"reproduced"' "$WORK_DIR/mitigated.jsonl" \
    || control_failed "mitigated exit 0 without reproduced status" "status-exit-divergence"
else
  grep -qF '"status":"not_reproduced"' "$WORK_DIR/mitigated.jsonl" \
    || control_failed "mitigated exit 2 without not_reproduced status" "status-exit-divergence"
fi

if [ "$NORMAL_RC" -eq 0 ]; then
  if [ "$MITIGATED_RC" -eq 2 ] && [ "$(probe_field_int mitigated changed)" = "0" ]; then
    emit_summary "vulnerable_behavior_reproduced" "mitigation_control_passed" "-"
    exit 0
  fi
  control_failed "mitigation control did not stay clean" "mitigation-control-dirty"
fi

# Normal run did not reproduce. If only the mitigated run reproduced, the
# negative control is broken: control failure, never a reproduction.
if [ "$MITIGATED_RC" -eq 0 ]; then
  control_failed "only the mitigated run reproduced (inverted control)" "inverted-control"
fi

emit_summary "inconclusive" "-" "behavior-not-reproduced"
exit 2
