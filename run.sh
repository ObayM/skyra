#!/bin/bash
set -u
mkdir -p "$OUT"
bin=pkg/Skyra.app/Contents/MacOS/skyra
[ -f "$bin" ] || bin=dist/Skyra-x86_64.AppImage
echo "binary: $bin"
mv skyra/helper skyra/helper.away
trap 'mv skyra/helper.away skyra/helper' EXIT
export APPIMAGE_EXTRACT_AND_RUN=1
export SKYRA_SHOT="$OUT/shot.png" SKYRA_SHOT_DELAY=20000,60000
if [ "$RUNNER_OS" = Linux ]; then
  timeout 180 xvfb-run -a -s "-screen 0 1440x900x24" "$bin" > "$OUT/app.log" 2>&1
else
  perl -e 'alarm shift; exec @ARGV or die "exec: $!\n"' 180 "$bin" > "$OUT/app.log" 2>&1
fi
echo $? > "$OUT/exit"
