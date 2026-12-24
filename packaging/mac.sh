#!/bin/bash
set -euo pipefail
rm -rf pkg dist skyra.iconset && mkdir -p pkg dist skyra.iconset
app=pkg/Skyra.app
cp -R build/app/skyra.app "$app"
resources=$app/Contents/Resources
mkdir -p "$resources/helper/vendor" "$resources/limn"
cp "$(command -v bun)" "$app/Contents/MacOS/bun"
cp -r skyra/helper/src "$resources/helper/src"
cp skyra/helper/package.json "$resources/helper/"
bun build skyra/helper/vendor/agent.js --target=bun --format=esm --minify --outfile="$resources/helper/vendor/agent.js"
cp skyra/helper/vendor/nacl.js "$resources/helper/vendor/"
printf 'export { compile, compileLesson, CompileError, formatCompileError } from "../limn/dist/index.js"\n' > pkg/limn-entry.js
bun build pkg/limn-entry.js --target=bun --format=esm --minify --outfile="$resources/limn/index.js"
rm -f pkg/limn-entry.js
for size in 16 32 128 256 512; do
  sips -z $size $size skyra/packaging/icon.png --out skyra.iconset/icon_${size}x${size}.png >/dev/null
  sips -z $((size * 2)) $((size * 2)) skyra/packaging/icon.png --out skyra.iconset/icon_${size}x${size}@2x.png >/dev/null
done
iconutil -c icns skyra.iconset -o "$resources/skyra.icns"
macdeployqt "$app" -qmldir=skyra/app -qmldir=limn/render-qt -executable="$app/Contents/MacOS/skyra-figure"
rm -rf "$resources/qml/QtQuick/Pdf" \
  "$resources/qml/QtQuick/Controls/"{designer,FluentWinUI3,Fusion,Imagine,Material,Universal,iOS,macOS} \
  "$resources/qml/QtQuick/Dialogs/quickimpl/qml/"+{FluentWinUI3,Fusion,Imagine,Material,Universal,iOS,macOS} \
  "$app/Contents/PlugIns/"{sqldrivers,qmltooling} \
  "$app/Contents/Frameworks/"QtQuickControls2{FluentWinUI3,Fusion,Imagine,Material,Universal,iOS,macOS}*.framework \
  "$app/Contents/Frameworks/QtPdfQuick.framework" \
  "$app/Contents/Frameworks/QtPdfWidgets.framework"
find "$app/Contents/PlugIns/imageformats" -type f ! -name 'libqjpeg.dylib' ! -name 'libqsvg.dylib' ! -name 'libqico.dylib' -delete 2>/dev/null || true
strip -x "$app/Contents/MacOS/skyra" "$app/Contents/MacOS/skyra-figure"
codesign --force --deep --sign - "$app"
ln -s /Applications pkg/Applications
hdiutil create -volname Skyra -srcfolder pkg -ov -format ULMO dist/Skyra-mac.dmg
ls -la dist
