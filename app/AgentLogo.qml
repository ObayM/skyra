import QtQuick

Image {
    id: logo

    property string provider
    property real size: 18

    width: size
    height: size
    source: provider === "codex" ? "logos/codex.svg" : provider === "agy" ? "logos/gemini.png" : "logos/claude.svg"
    sourceSize: Qt.size(size * 2, size * 2)
    fillMode: Image.PreserveAspectFit
    smooth: true
    mipmap: true
}
