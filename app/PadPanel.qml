import QtQuick
import Pad
import MathBox

FocusScope {
    id: panel

    property Chat chat
    property string side: "pen"
    property string checkBlocked
    property string loadedId
    property bool inkDirty
    property bool typedDirty
    property alias penHeight: pen.penHeight
    property bool wide
    readonly property alias inkRight: pen.inkRight
    readonly property bool typing: side === "type"

    signal checked(int lines, string typed)
    signal sideChosen(string side)
    signal boxLeft

    function store() {
        saver.stop()
        if (loadedId && inkDirty)
            ChatStore.savePad(loadedId, pen.save())
        if (loadedId && typedDirty)
            ChatStore.saveTyped(loadedId, box.save())
        inkDirty = false
        typedDirty = false
    }

    function undo() {
        if (!typing)
            pen.undo()
    }

    function focusBox() {
        if (typing)
            box.forceActiveFocus()
    }

    function choose(picked) {
        sideChosen(picked)
        if (picked === "type")
            box.forceActiveFocus()
        else if (box.activeFocus)
            boxLeft()
    }

    implicitWidth: PadTheme.padWidth

    Connections {
        target: ChatStore

        function onArrived(what) {
            if (!panel.loadedId || !(what.pads ?? []).includes(panel.loadedId))
                return
            panel.store()
            pen.load(ChatStore.loadPad(panel.loadedId))
            box.load(ChatStore.loadTyped(panel.loadedId))
        }
    }

    onChatChanged: {
        store()
        loadedId = chat?.chatId ?? ""
        pen.load(loadedId ? ChatStore.loadPad(loadedId) : "{}")
        box.load(loadedId ? ChatStore.loadTyped(loadedId) : "{}")
    }

    Pad {
        id: pen

        wide: panel.wide
        anchors.fill: parent
        title: ""
        checkBlocked: panel.checkBlocked
        opacity: panel.typing ? 0 : 1
        visible: opacity > 0
        onDrawingChanged: if (drawing) forceActiveFocus()
        onEdited: {
            panel.inkDirty = true
            saver.restart()
        }
        onCheckRequested: {
            const shot = pen.exportImage(ChatStore.padImage(panel.loadedId))
            if (shot.path)
                panel.checked(shot.lines.length, "")
        }

        Behavior on opacity {
            NumberAnimation {
                duration: Theme.fadeDuration
            }
        }
    }

    MathBox {
        id: box

        wide: panel.wide
        anchors.fill: parent
        z: panel.typing ? 1 : 0
        title: ""
        checkBlocked: panel.checkBlocked
        notation: panel.chat?.notation ?? ""
        opacity: panel.typing ? 1 : 0
        visible: opacity > 0
        Keys.onEscapePressed: panel.boxLeft()
        onEdited: {
            panel.typedDirty = true
            saver.restart()
        }
        onCheckRequested: panel.checked(box.lines[box.lines.length - 1].number, box.working())

        Behavior on opacity {
            NumberAnimation {
                duration: Theme.fadeDuration
            }
        }
    }

    Rectangle {
        z: 2
        anchors.left: parent.left
        anchors.leftMargin: 12
        y: panel.wide ? parent.height - height - 12 : 14
        width: sides.width + 6
        height: 32
        radius: Theme.radiusRow
        color: "transparent"
        border.color: Theme.inputLine

        Row {
            id: sides

            x: 3
            y: 3

            Repeater {
                model: [{ side: "pen", label: qsTr("Write") }, { side: "type", label: qsTr("Type") }]

                delegate: Pressable {
                    id: option

                    required property var modelData
                    readonly property bool chosen: panel.side === modelData.side

                    width: name.implicitWidth + 24
                    height: 26
                    cursorShape: chosen ? Qt.ArrowCursor : Qt.PointingHandCursor
                    Accessible.role: Accessible.RadioButton
                    Accessible.name: modelData.label
                    Accessible.checkable: true
                    Accessible.checked: chosen
                    onClicked: if (!chosen) panel.choose(modelData.side)

                    Rectangle {
                        anchors.fill: parent
                        radius: Theme.radiusRow - 3
                        color: option.chosen ? Qt.alpha(Theme.contrast, 0.1) : option.containsMouse ? Theme.hover : "transparent"

                        Behavior on color {
                            ColorAnimation {
                                duration: Theme.hoverDuration
                            }
                        }
                    }

                    Text {
                        id: name

                        anchors.centerIn: parent
                        text: option.modelData.label
                        color: option.chosen || option.containsMouse ? Theme.text : Theme.secondText
                        font.pixelSize: Theme.sizeSecond
                        font.weight: Font.Medium

                        Behavior on color {
                            ColorAnimation {
                                duration: Theme.hoverDuration
                            }
                        }
                    }
                }
            }
        }
    }

    Timer {
        id: saver

        interval: 1000
        onTriggered: pen.drawing ? restart() : panel.store()
    }

    Connections {
        target: Agent

        function onPadMarked(chat, wrong) {
            if (chat !== panel.loadedId)
                return
            const target = panel.chat.typedCheck ? box : pen
            if (wrong && panel.typing !== panel.chat.typedCheck)
                panel.sideChosen(panel.chat.typedCheck ? "type" : "pen")
            if (wrong)
                target.markWrong(wrong)
            else
                target.markRight()
        }
    }

    Connections {
        target: Qt.application

        function onAboutToQuit() {
            panel.store()
        }
    }
}
