pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Effects
import QtQuick.Controls.Basic as Controls

Controls.Popup {
    id: dialog

    required property Library library
    property string subject
    property string difficulty: "hard"
    property int count: 10

    readonly property string scope: field.text.trim()
    readonly property string blocked: !dialog.library.subjectOf(subject) && !scope ? qsTr("Name a topic first") : ""

    function ask(subjectId, covers) {
        subject = dialog.library.subjectOf(subjectId) ? subjectId : ""
        field.text = covers
        open()
    }

    function start() {
        if (blocked)
            return
        close()
        dialog.library.startExam({ subject, scope, difficulty, count })
    }

    component Label: Text {
        anchors.left: parent.left
        topPadding: 18
        bottomPadding: 8
        color: Theme.secondText
        font.pixelSize: Theme.sizeSecond
    }

    width: 480
    padding: 24
    modal: true
    focus: true
    closePolicy: Controls.Popup.CloseOnEscape | Controls.Popup.CloseOnPressOutside
    onOpened: field.forceActiveFocus()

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
        Row {
            anchors.left: parent.left
            spacing: 10

            Icon {
                anchors.verticalCenter: parent.verticalCenter
                path: Exam.icon
            }

            Text {
                anchors.verticalCenter: parent.verticalCenter
                text: qsTr("New exam")
                color: Theme.text
                font.pixelSize: Theme.sizeHeading
                font.weight: Font.Medium
                font.letterSpacing: Theme.tracking
            }
        }

        Text {
            width: parent.width
            topPadding: 6
            horizontalAlignment: Text.AlignLeft
            wrapMode: Text.Wrap
            text: qsTr("One question at a time, with no timer. Anything you miss is explained right after.")
            color: Theme.secondText
            font.pixelSize: Theme.sizeSecond
        }

        Label {
            text: qsTr("Subject")
        }

        Select {
            anchors.left: parent.left
            name: qsTr("Subject")
            value: dialog.subject
            options: dialog.library.subjectOrder.map(entry => ({ value: entry.id, label: entry.name })).concat([{ value: "", label: qsTr("Free study") }])
            onPicked: value => dialog.subject = value
        }

        Label {
            text: qsTr("What to cover")
        }

        Rectangle {
            width: parent.width
            height: 40
            radius: Theme.radiusRow
            color: Theme.surface
            border.color: field.activeFocus ? Theme.blueLight : Theme.inputLine

            TextInput {
                id: field

                anchors.left: parent.left
                anchors.leftMargin: 12
                width: parent.width - 24
                anchors.verticalCenter: parent.verticalCenter
                horizontalAlignment: TextInput.AlignLeft
                clip: true
                color: Theme.text
                selectionColor: Theme.selection
                selectedTextColor: Theme.text
                font.pixelSize: Theme.sizeBody
                Accessible.name: qsTr("What to cover")
                onAccepted: dialog.start()

                Text {
                    visible: !field.text && !field.preeditText
                    width: parent.width
                    horizontalAlignment: Text.AlignLeft
                    elide: Text.ElideRight
                    text: dialog.library.subjectOf(dialog.subject) ? qsTr("The whole subject, or name chapters and topics") : qsTr("Name a topic, like organic acids")
                    color: Theme.faintText
                    font: field.font
                }
            }
        }

        Label {
            text: qsTr("Difficulty")
        }

        Row {
            anchors.left: parent.left
            spacing: Theme.chipGap

            Repeater {
                model: Exam.levels

                delegate: Chip {
                    required property string modelData

                    text: Exam.level(modelData)
                    tone: dialog.difficulty === modelData ? "chosen" : ""
                    onClicked: dialog.difficulty = modelData
                }
            }
        }

        Text {
            width: parent.width
            topPadding: 8
            horizontalAlignment: Text.AlignLeft
            wrapMode: Text.Wrap
            text: Exam.about(dialog.difficulty)
            color: Theme.secondText
            font.pixelSize: Theme.sizeSecond
        }

        Label {
            text: qsTr("Questions")
        }

        Row {
            anchors.left: parent.left
            spacing: Theme.chipGap

            Repeater {
                model: Exam.counts

                delegate: Chip {
                    required property int modelData

                    text: modelData
                    tone: dialog.count === modelData ? "chosen" : ""
                    Accessible.name: qsTr("%n questions", "", modelData)
                    onClicked: dialog.count = modelData
                }
            }
        }

        Item {
            width: 1
            height: 24
        }

        Item {
            width: parent.width
            height: go.implicitHeight

            Text {
                anchors.left: parent.left
                anchors.right: cancel.left
                anchors.rightMargin: 12
                anchors.verticalCenter: parent.verticalCenter
                horizontalAlignment: Text.AlignLeft
                elide: Text.ElideRight
                text: dialog.blocked
                color: Theme.secondText
                font.pixelSize: Theme.sizeSecond
            }

            Button {
                id: cancel

                anchors.right: go.left
                anchors.rightMargin: Theme.chipGap
                kind: "ghost"
                small: true
                label: qsTr("Cancel")
                onClicked: dialog.close()
            }

            Button {
                id: go

                anchors.right: parent.right
                small: true
                label: qsTr("Start exam")
                enabled: dialog.blocked === ""
                onClicked: dialog.start()
            }
        }
    }
}
