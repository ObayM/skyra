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
rm -rf "$app/usr/translations" \
  "$app/usr/qml/QtWayland" \
  "$app/usr/qml/QtQuick/Pdf" \
  "$app/usr/qml/QtQuick/Controls/"{designer,FluentWinUI3,Fusion,Imagine,Material,Universal} \
  "$app/usr/qml/QtQuick/Dialogs/quickimpl/qml/"+{FluentWinUI3,Fusion,Imagine,Material,Universal} \
  "$app/usr/plugins/"{wayland-graphics-integration-server,sqldrivers,qmltooling,position,sensors,texttospeech,multimedia,geoservices,sceneparsers,geometryloaders,renderers,renderplugins,webview} \
  "$app/usr/lib/"libQt6QuickControls2{FluentWinUI3,Fusion,Imagine,Material,Universal}* \
  "$app/usr/lib/"libQt6WaylandCompositor* \
  "$app/usr/lib/"libQt6WaylandEglCompositorHwIntegration* \
  "$app/usr/lib/"libQt6PdfQuick* \
  "$app/usr/lib/"libQt6PdfWidgets*
find "$app/usr/plugins/imageformats" -type f ! -name 'libqjpeg.so' ! -name 'libqsvg.so' ! -name 'libqico.so' -delete 2>/dev/null || true
strip --strip-unneeded "$bin/skyra" "$bin/skyra-figure"
find "$app/usr/lib" "$app/usr/plugins" "$app/usr/qml" -type f -name '*.so*' -exec strip --strip-unneeded {} + 2>/dev/null || true
mkdir -p "$bin/helper/vendor" "$bin/limn"
cp "$(command -v bun)" "$bin/bun"
cp -r skyra/helper/src "$bin/helper/src"
cp skyra/helper/package.json "$bin/helper/"
bun build skyra/helper/vendor/agent.js --target=bun --format=esm --minify --outfile="$bin/helper/vendor/agent.js"
cp skyra/helper/vendor/nacl.js "$bin/helper/vendor/"
printf 'export { compile, compileLesson, CompileError, formatCompileError } from "../limn/dist/index.js"\n' > tools/limn-entry.js
bun build tools/limn-entry.js --target=bun --format=esm --minify --outfile="$bin/limn/index.js"
LDAI_OUTPUT=dist/Skyra-x86_64.AppImage linuxdeploy-plugin-appimage --appdir "$app"
ls -la dist
