set -eu
cd "$GITHUB_WORKSPACE/limn"
bun install && node tools/build.mjs
cd ../skyra/mobile
npm ci --no-audit --no-fund
LIMN_DIR="$GITHUB_WORKSPACE/limn" node stage/build.mjs
npx expo prebuild --platform android --no-install
cd android
./gradlew assembleRelease -PreactNativeArchitectures="$ABI" --console=plain -q
mkdir -p "$OUT"
cp app/build/outputs/apk/release/app-release.apk "$OUT/skyra-$ABI.apk"
ls -la "$OUT"
