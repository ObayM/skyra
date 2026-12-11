#!/bin/bash
set -euo pipefail
pkg=pkg/Skyra
rm -rf pkg
mkdir -p "$pkg/helper/vendor"
cp "$(find build -name skyra.exe | head -1)" "$pkg/"
figure=$(find build -name skyra-figure.exe | head -1)
windeployqt --release --no-translations --qmldir skyra/app --qmldir limn/render-qt "$pkg/skyra.exe"
if [ -n "$figure" ]; then
  cp "$figure" "$pkg/"
  windeployqt --release --no-translations "$pkg/skyra-figure.exe"
fi
for dll in msvcp140.dll msvcp140_1.dll msvcp140_2.dll vcruntime140.dll vcruntime140_1.dll; do
  cp "/c/Windows/System32/$dll" "$pkg/"
done
cp "$(command -v bun)" "$pkg/bun.exe"
cp -r skyra/helper/src "$pkg/helper/src"
cp skyra/helper/package.json "$pkg/helper/"
cp skyra/helper/vendor/agent.js "$pkg/helper/vendor/"
cp -r limn/dist "$pkg/limn"
ls "$pkg"
