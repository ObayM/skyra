import QtQuick

Item {
    id: logo

    property string provider
    property real size: 18

    width: size
    height: size

    Image {
        visible: logo.provider !== "api"
        anchors.fill: parent
        source: logo.provider === "codex" ? "logos/codex.svg" : logo.provider === "agy" ? "logos/gemini.png" : logo.provider === "api" ? "" : "logos/claude.svg"
        sourceSize: Qt.size(logo.size * 2, logo.size * 2)
        fillMode: Image.PreserveAspectFit
        smooth: true
        mipmap: true
    }

    Icon {
        visible: logo.provider === "api"
        size: logo.size
        color: Theme.text
        path: "M12 22v-5M9 8V2M15 8V2M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8z"
    }
}
