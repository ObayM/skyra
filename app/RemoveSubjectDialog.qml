import QtQuick
import QtQuick.Effects
import QtQuick.Controls.Basic as Controls

Controls.Popup {
    id: dialog

    required property Library library
    property var subject: null

    function ask(id) {
        subject = library.subjectOf(id)
        open()
    }

    width: 440
    padding: 24
    modal: true
    focus: true
    closePolicy: Controls.Popup.CloseOnEscape | Controls.Popup.CloseOnPressOutside

    Controls.Overlay.modal: Rectangle {
        color: Qt.rgba(0, 0, 0, 0.5)
    }

    background: Item {
        RectangularShadow {
            anchors.fill: parent
            offset.y: 16
            blur: 40
            spread: -12
            radius: Theme.radiusButton
            color: Qt.rgba(0, 0, 0, 0.95)
        }

        Rectangle {
            anchors.fill: parent
            radius: Theme.radiusButton
            color: Theme.raised
            border.color: Theme.surfaceInputLine

            EdgeLight {
                inset: Theme.radiusButton
            }
        }
    }

    enter: Transition {
        NumberAnimation {
            property: "opacity"
            from: 0
            to: 1
            duration: Theme.menuInDuration
        }
        NumberAnimation {
            property: "scale"
            from: Theme.motion ? 0.98 : 1
            to: 1
            duration: Theme.menuInDuration
            easing.type: Easing.Bezier
            easing.bezierCurve: Theme.ease
        }
    }

    exit: Transition {
        NumberAnimation {
            property: "opacity"
            to: 0
            duration: Theme.menuOutDuration
        }
    }

    contentItem: Column {
        spacing: 14

        Text {
            width: parent.width
            horizontalAlignment: Text.AlignLeft
            elide: Text.ElideRight
            text: qsTr("Remove %1?").arg(dialog.subject?.name ?? "")
            color: Theme.text
            font.pixelSize: Theme.sizeHeading
            font.weight: Font.Medium
            font.letterSpacing: Theme.tracking
        }

        Text {
            width: parent.width
            horizontalAlignment: Text.AlignLeft
            wrapMode: Text.Wrap
            text: qsTr("Its chats move to Archived and its stars stay in your sky. Nothing in %1 is deleted.").arg(ChatStore.label(dialog.subject?.folder ?? ""))
            color: Theme.secondText
            font.pixelSize: Theme.sizeSecond
            lineHeightMode: Text.FixedHeight
            lineHeight: 21
        }

        Row {
            anchors.right: parent.right
            topPadding: 4
            spacing: 8

            Button {
                kind: "second"
                small: true
                label: qsTr("Keep subject")
                onClicked: dialog.close()
            }

            Button {
                small: true
                label: qsTr("Remove subject")
                onClicked: {
                    dialog.close()
                    dialog.library.removeSubject(dialog.subject.id)
                }
            }
        }
    }
}
