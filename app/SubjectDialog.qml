import QtQuick
import QtQuick.Effects
import QtQuick.Controls.Basic as Controls
import "lesson.mjs" as Lesson

Controls.Popup {
    id: dialog

    required property Library library
    property bool failed
    property bool tooBig
    property string picked

    readonly property string name: field.text.trim()
    readonly property string folder: ChatStore.subjectFolder(name)
    readonly property string notation: picked || Lesson.subjectNotation({ name })

    signal folderWanted(string name, string notation)

    function ask(name, big, notation) {
        field.text = name
        failed = false
        tooBig = big
        picked = notation ?? ""
        open()
    }

    function create() {
        if (!folder)
            return
        if (!ChatStore.makeFolder(folder)) {
            failed = true
            return
        }
        close()
        library.addSubject(name, folder, picked)
    }

    width: 440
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
        spacing: 14

        Item {
            width: parent.width
            height: Math.max(heading.height, course.height)

            Text {
                id: heading

                anchors.left: parent.left
                anchors.verticalCenter: parent.verticalCenter
                text: qsTr("New subject")
                color: Theme.text
                font.pixelSize: Theme.sizeHeading
                font.weight: Font.Medium
                font.letterSpacing: Theme.tracking
            }

            Button {
                id: course

                visible: dialog.library.mathlyOn
                anchors.right: parent.right
                anchors.rightMargin: -10
                anchors.verticalCenter: parent.verticalCenter
                kind: "ghost"
                small: true
                label: qsTr("Add Mathly course")
                onClicked: {
                    dialog.close()
                    dialog.library.openMathly()
                }
            }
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
                Accessible.name: qsTr("Subject name")
                onTextEdited: {
                    dialog.failed = false
                    dialog.tooBig = false
                }
                onAccepted: dialog.create()

                Text {
                    visible: !field.text && !field.preeditText
                    width: parent.width
                    horizontalAlignment: Text.AlignLeft
                    text: qsTr("Name it, like Chemistry")
                    color: Theme.faintText
                    font: field.font
                }
            }
        }

        Text {
            width: parent.width
            horizontalAlignment: Text.AlignLeft
            wrapMode: Text.Wrap
            text: dialog.failed ? qsTr("Skyra could not make a folder at %1. Try another name, or use a folder you have.").arg(ChatStore.label(dialog.folder))
                : dialog.tooBig ? qsTr("That folder is too big for one subject. Choose a folder inside it, like one for a single course.")
                : dialog.folder ? qsTr("Skyra keeps its files in %1.").arg(ChatStore.label(dialog.folder))
                : qsTr("Skyra makes a folder for its files.")
            color: dialog.failed || dialog.tooBig ? Theme.softRed : Theme.secondText
            font.pixelSize: Theme.sizeSecond
        }

        Item {
            visible: dialog.library.teaching !== "en" || Language.rightToLeft
            width: parent.width
            height: letters.height

            Text {
                anchors.left: parent.left
                anchors.right: letters.left
                anchors.rightMargin: 12
                anchors.verticalCenter: parent.verticalCenter
                horizontalAlignment: Text.AlignLeft
                elide: Text.ElideRight
                text: qsTr("Math in Arabic lessons")
                color: Theme.secondText
                font.pixelSize: Theme.sizeSecond
            }

            Select {
                id: letters

                anchors.right: parent.right
                name: qsTr("Math in Arabic lessons")
                value: dialog.notation
                options: [{ value: "book", label: qsTr("Book letters (س، ص، جا)") }, { value: "latin", label: qsTr("Latin letters (x, y, sin)") }]
                onPicked: value => dialog.picked = value
            }
        }

        Item {
            width: parent.width
            height: create.implicitHeight

            Button {
                anchors.left: parent.left
                kind: "second"
                small: true
                label: qsTr("Choose folder")
                onClicked: {
                    dialog.close()
                    dialog.folderWanted(dialog.name, dialog.picked)
                }
            }

            Button {
                id: create

                anchors.right: parent.right
                small: true
                label: qsTr("Create subject")
                enabled: dialog.folder !== ""
                onClicked: dialog.create()
            }
        }
    }
}
