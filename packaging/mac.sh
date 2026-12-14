#!/bin/bash
set -euo pipefail
rm -rf pkg dist skyra.iconset && mkdir -p pkg dist skyra.iconset
app=pkg/Skyra.app
cp -R build/app/skyra.app "$app"
resources=$app/Contents/Resources
mkdir -p "$resources/helper/vendor"
cp "$(command -v bun)" "$app/Contents/MacOS/bun"
cp -r skyra/helper/src "$resources/helper/src"
cp skyra/helper/package.json "$resources/helper/"
cp skyra/helper/vendor/agent.js "$resources/helper/vendor/"
cp -r limn/dist "$resources/limn"
for size in 16 32 128 256 512; do
  sips -z $size $size skyra/packaging/icon.png --out skyra.iconset/icon_${size}x${size}.png >/dev/null
  sips -z $((size * 2)) $((size * 2)) skyra/packaging/icon.png --out skyra.iconset/icon_${size}x${size}@2x.png >/dev/null
done
iconutil -c icns skyra.iconset -o "$resources/skyra.icns"
macdeployqt "$app" -qmldir=skyra/app -qmldir=limn/render-qt -executable="$app/Contents/MacOS/skyra-figure"
codesign --force --deep --sign - "$app"
ln -s /Applications pkg/Applications
hdiutil create -volname Skyra -srcfolder pkg -ov -format UDZO dist/Skyra-mac.dmg
ls -la dist
