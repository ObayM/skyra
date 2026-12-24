#!/bin/bash
set -euo pipefail
version=$(sed -n 's/^project(skyra VERSION \([0-9.]*\).*/\1/p' skyra/CMakeLists.txt)
pkg=pkg/Skyra
rm -rf pkg dist && mkdir -p "$pkg/helper/vendor" "$pkg/limn" dist
cp "$(find build -name skyra.exe | head -1)" "$(find build -name skyra-figure.exe | head -1)" "$pkg/"
windeployqt --release --no-translations --no-compiler-runtime --no-opengl-sw --no-system-d3d-compiler --qmldir skyra/app --qmldir limn/render-qt "$pkg/skyra.exe"
windeployqt --release --no-translations --no-compiler-runtime --no-opengl-sw --no-system-d3d-compiler "$pkg/skyra-figure.exe"
rm -rf "$pkg/qml/QtQuick/Pdf" \
  "$pkg/qml/QtQuick/Controls/"{designer,FluentWinUI3,Fusion,Imagine,Material,Universal,Windows} \
  "$pkg/qml/QtQuick/Dialogs/quickimpl/qml/"+{FluentWinUI3,Fusion,Imagine,Material,Universal,Windows} \
  "$pkg/"{sqldrivers,qmltooling} \
  "$pkg/"Qt6QuickControls2{FluentWinUI3,Fusion,Imagine,Material,Universal,Windows}*.dll \
  "$pkg/"Qt6PdfQuick*.dll \
  "$pkg/"Qt6PdfWidgets*.dll
find "$pkg/imageformats" -type f ! -name 'qjpeg.dll' ! -name 'qsvg.dll' ! -name 'qico.dll' -delete 2>/dev/null || true
for dll in msvcp140.dll msvcp140_1.dll msvcp140_2.dll vcruntime140.dll vcruntime140_1.dll; do
  cp "/c/Windows/System32/$dll" "$pkg/"
done
cp "$(command -v bun)" "$pkg/bun.exe"
cp -r skyra/helper/src "$pkg/helper/src"
cp skyra/helper/package.json "$pkg/helper/"
bun build skyra/helper/vendor/agent.js --target=bun --format=esm --minify --outfile="$pkg/helper/vendor/agent.js"
cp skyra/helper/vendor/nacl.js "$pkg/helper/vendor/"
printf 'export { compile, compileLesson, CompileError, formatCompileError } from "../limn/dist/index.js"\n' > pkg/limn-entry.js
bun build pkg/limn-entry.js --target=bun --format=esm --minify --outfile="$pkg/limn/index.js"
rm -f pkg/limn-entry.js
iscc="/c/Program Files (x86)/Inno Setup 6/ISCC.exe"
[ -x "$iscc" ] || choco install innosetup -y --no-progress
MSYS_NO_PATHCONV=1 "$iscc" /Q "/DVersion=$version" "/DSource=$(cygpath -w "$PWD/$pkg")" "/O$(cygpath -w "$PWD/dist")" "$(cygpath -w "$PWD/skyra/packaging/skyra.iss")"
ls -la dist
