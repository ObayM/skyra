#!/bin/bash
set -euo pipefail
version=$(sed -n 's/^project(skyra VERSION \([0-9.]*\).*/\1/p' skyra/CMakeLists.txt)
pkg=pkg/Skyra
rm -rf pkg dist && mkdir -p "$pkg/helper/vendor" dist
cp "$(find build -name skyra.exe | head -1)" "$(find build -name skyra-figure.exe | head -1)" "$pkg/"
windeployqt --release --no-translations --qmldir skyra/app --qmldir limn/render-qt "$pkg/skyra.exe"
windeployqt --release --no-translations "$pkg/skyra-figure.exe"
for dll in msvcp140.dll msvcp140_1.dll msvcp140_2.dll vcruntime140.dll vcruntime140_1.dll; do
  cp "/c/Windows/System32/$dll" "$pkg/"
done
cp "$(command -v bun)" "$pkg/bun.exe"
cp -r skyra/helper/src "$pkg/helper/src"
cp skyra/helper/package.json "$pkg/helper/"
cp skyra/helper/vendor/agent.js "$pkg/helper/vendor/"
cp -r limn/dist "$pkg/limn"
iscc="/c/Program Files (x86)/Inno Setup 6/ISCC.exe"
[ -x "$iscc" ] || choco install innosetup -y --no-progress
MSYS_NO_PATHCONV=1 "$iscc" /Q "/DVersion=$version" "/DSource=$(cygpath -w "$PWD/$pkg")" "/O$(cygpath -w "$PWD/dist")" "$(cygpath -w "$PWD/skyra/packaging/skyra.iss")"
ls -la dist
