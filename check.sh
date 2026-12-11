#!/bin/bash
set -u
log="$OUT/app.log"
[ -f "$OUT/helper.log" ] && log="$OUT/helper.log"
exit_code=$(tr -d '\r\n ' < "$OUT/exit" 2>/dev/null)
line() { grep -a -m1 "^\[helper\] $1 " "$log" 2>/dev/null | tr -d '\r'; }
{
  echo "### $RUNNER_OS"
  echo "app exit: ${exit_code:-none}"
  for agent in claude codex agy; do
    found=$(line "$agent")
    echo "- ${found:-$agent: no line in the log}"
  done
  for shot in "$OUT"/shot*.png; do [ -f "$shot" ] && echo "- shot: $(basename "$shot")"; done
} | tee -a "${GITHUB_STEP_SUMMARY:-/dev/null}"
status=0
for agent in claude agy; do
  found=$(line "$agent")
  if [ -z "$found" ] || [[ "$found" == *"not found"* ]]; then echo "::error::$agent was not found"; status=1; fi
done
[ "$exit_code" = 0 ] || { echo "::error::the app did not exit cleanly ($exit_code)"; status=1; }
ls "$OUT"/shot*.png > /dev/null 2>&1 || { echo "::error::no screenshot"; status=1; }
echo "--- log"
tail -60 "$log" 2>/dev/null
exit $status
