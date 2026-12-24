import QtQuick
import QtQuick.Effects

Item {
    id: view

    property var photo
    property real room
    readonly property var box: photo?.box ?? null

    width: picture.width
    height: picture.height

    Image {
        id: picture

        readonly property real scaling: Math.min(1, view.room / implicitWidth, view.room * 1.4 / implicitHeight)

        width: status === Image.Ready ? implicitWidth * scaling : view.room
        height: status === Image.Ready ? implicitHeight * scaling : view.room * 0.6
        source: view.photo ? ChatStore.figures + "/" + view.photo.name : ""
        asynchronous: true
        mipmap: true
        layer.enabled: true
        layer.effect: MultiEffect {
            maskEnabled: true
            maskSource: corners
        }
    }

    Rectangle {
        id: corners

        anchors.fill: picture
        visible: false
        layer.enabled: true
        radius: Theme.radiusCard
    }

    Rectangle {
        anchors.fill: parent
        radius: Theme.radiusCard
        color: picture.status === Image.Ready ? "transparent" : Theme.raised
        border.color: picture.status === Image.Ready ? "transparent" : Theme.surfaceLine

        Text {
            anchors.centerIn: parent
            width: parent.width - 32
            visible: picture.status === Image.Error
            horizontalAlignment: Text.AlignHCenter
            wrapMode: Text.Wrap
            text: qsTr("This photo is not on this computer yet.")
            color: Theme.secondText
            font.pixelSize: Theme.sizeSmall
        }
    }

    Rectangle {
        visible: view.box !== null && picture.status === Image.Ready
        x: (view.box?.[0] ?? 0) * view.width - 4
        y: (view.box?.[1] ?? 0) * view.height - 4
        width: ((view.box?.[2] ?? 0) - (view.box?.[0] ?? 0)) * view.width + 8
        height: ((view.box?.[3] ?? 0) - (view.box?.[1] ?? 0)) * view.height + 8
        radius: 6
        color: "transparent"
        border.color: "#d23f3f"
        border.width: 2
    }
}
