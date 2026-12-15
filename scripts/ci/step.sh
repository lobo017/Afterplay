#!/usr/bin/env bash
# One step of the GitHub gate (.github/workflows/gate.yml), as hpc/container/common.sh's wc_step did on Juno: runs the
# command, logs it to <results>/<name>.log and appends "<name><TAB><exit code><TAB><seconds>" to <results>/steps.tsv.
# Exits with the command's exit code. The step's hard limit is the workflow step's timeout-minutes (macOS has no
# `timeout` command); a step cut off there writes no line, which the report reads as "did not finish".
# Written for bash 3.2 (macOS).
#
#   bash scripts/ci/step.sh <results dir> <name> <command...>
set -u
if [ "$#" -lt 3 ]; then
  echo "usage: step.sh <results dir> <name> <command...>" >&2
  exit 64
fi
results="$1"
name="$2"
shift 2
mkdir -p "$results"
echo "=== [$name] $*"
start=$(date +%s)
"$@" 2>&1 | tee "$results/$name.log"
rc=${PIPESTATUS[0]}
seconds=$(($(date +%s) - start))
printf '%s\t%s\t%s\n' "$name" "$rc" "$seconds" >>"$results/steps.tsv"
echo "=== [$name] exit $rc after $seconds s"
exit "$rc"
