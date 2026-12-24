set -eu
cd "$GITHUB_WORKSPACE/limn"
bun install && node tools/build.mjs
cd ../skyra/mobile
npm ci --no-audit --no-fund
LIMN_DIR="$GITHUB_WORKSPACE/limn" node stage/build.mjs
npx expo prebuild --platform android --no-install
cd android
for try in 1 2 3 4; do
  ./gradlew assembleRelease -PreactNativeArchitectures="$ABI" -x lintVitalRelease -x lintVitalAnalyzeRelease -x lintVitalReportRelease --console=plain -q && break
  [ "$try" = 4 ] && exit 1
  sleep $((try * 30))
done
mkdir -p "$OUT"
cp app/build/outputs/apk/release/app-release.apk "$OUT/skyra-$ABI.apk"
ls -la "$OUT"
