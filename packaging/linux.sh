#!/bin/bash
set -euo pipefail
app=$PWD/AppDir
bin=$app/usr/bin
rm -rf "$app" dist tools && mkdir -p "$bin" dist tools
cp build/app/skyra build/app/skyra-figure "$bin/"
cp skyra/packaging/icon.svg tools/skyra.svg
for tool in linuxdeploy/linuxdeploy/releases/download/continuous/linuxdeploy-x86_64.AppImage \
            linuxdeploy/linuxdeploy-plugin-qt/releases/download/continuous/linuxdeploy-plugin-qt-x86_64.AppImage \
            linuxdeploy/linuxdeploy-plugin-appimage/releases/download/continuous/linuxdeploy-plugin-appimage-x86_64.AppImage; do
  curl -fsSL --retry 3 --retry-all-errors -o "tools/$(basename "$tool" -x86_64.AppImage)" "https://github.com/$tool"
done
chmod +x tools/*
export PATH=$PWD/tools:$PATH APPIMAGE_EXTRACT_AND_RUN=1 NO_STRIP=1
QMAKE="$QT_ROOT_DIR/bin/qmake" QML_SOURCES_PATHS="$PWD/skyra/app:$PWD/limn/render-qt" \
EXTRA_PLATFORM_PLUGINS="libqwayland.so" EXTRA_QT_MODULES="waylandcompositor" \
  linuxdeploy --appdir "$app" --executable "$bin/skyra" --executable "$bin/skyra-figure" \
    --desktop-file skyra/packaging/skyra.desktop --icon-file tools/skyra.svg --plugin qt
mkdir -p "$bin/helper/vendor"
cp "$(command -v bun)" "$bin/bun"
cp -r skyra/helper/src "$bin/helper/src"
cp skyra/helper/package.json "$bin/helper/"
cp skyra/helper/vendor/agent.js "$bin/helper/vendor/"
cp -r limn/dist "$bin/limn"
LDAI_OUTPUT=dist/Skyra-x86_64.AppImage linuxdeploy-plugin-appimage --appdir "$app"
ls -la dist
