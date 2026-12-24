pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Controls.Basic as Controls
import Limn

Item {
    id: proposal

    property var cards: []
    property var progress: ({})
    property string notation
    property string subjectName
    readonly property var dropped: progress.dropped ?? []
    readonly property int kept: cards.length - dropped.length
    readonly property bool saved: progress.saved !== undefined
    readonly property bool replaced: !!progress.replaced
    readonly property var lessons: cards.some(card => card.lesson) ? ChatStore.list().reduce((all, chat) => Object.assign(all, { [chat.chatId]: chat.title }), {}) : ({})

    signal changed(var progress)
    signal edited(int index, var fields)

    implicitHeight: replaced ? gone.implicitHeight : box.height

    function toggle(index) {
        const left = dropped.includes(index) ? dropped.filter(i => i !== index) : dropped.concat([index])
        changed(Object.assign({}, progress, { dropped: left }))
    }

    Text {
        id: gone

        visible: proposal.replaced
        width: parent.width
        horizontalAlignment: Text.AlignLeft
        wrapMode: Text.Wrap
        text: qsTr("These review cards were replaced by the ones below.")
        color: Theme.secondText
        font.pixelSize: Theme.sizeSecond
    }

    Rectangle {
        id: box

        visible: !proposal.replaced
        width: parent.width
        height: column.implicitHeight
        radius: Theme.radiusCard
        color: Theme.surface
        border.color: Theme.surfaceLine

        Column {
            id: column

            x: 16
            width: parent.width - 32
            topPadding: 12
            bottomPadding: 14

            Text {
                height: 30
                width: parent.width
                horizontalAlignment: Text.AlignLeft
                verticalAlignment: Text.AlignVCenter
                text: qsTr("Review cards")
                color: Theme.secondText
                font.pixelSize: Theme.sizeSecond
            }

            Repeater {
                model: proposal.cards

                delegate: Item {
                    id: row

                    required property var modelData
                    required property int index
                    readonly property bool keep: !proposal.dropped.includes(index)

                    readonly property string lesson: modelData.lesson && (index === 0 || proposal.cards[index - 1].lesson !== modelData.lesson) ? proposal.lessons[modelData.lesson] ?? "" : ""

                    width: column.width
                    height: texts.implicitHeight + 24
                    opacity: keep ? 1 : 0.45

                    Rectangle {
                        width: parent.width
                        height: 1
                        color: Theme.line
                    }

                    Pressable {
                        id: tick

                        visible: !proposal.saved
                        anchors.right: parent.right
                        y: 12
                        width: 32
                        height: 32
                        pressScale: Theme.pressScale
                        Accessible.role: Accessible.CheckBox
                        Accessible.name: qsTr("Keep this card")
                        Accessible.checked: row.keep
                        onClicked: proposal.toggle(row.index)

                        Rectangle {
                            anchors.centerIn: parent
                            width: 20
                            height: 20
                            radius: 5
                            color: row.keep ? Theme.blue : "transparent"
                            border.color: row.keep ? Theme.blue : tick.containsMouse ? Theme.inputLineHover : Theme.inputLine

                            Icon {
                                visible: row.keep
                                anchors.centerIn: parent
                                size: 14
                                color: "white"
                                path: "M229.66,77.66l-128,128a8,8,0,0,1-11.32,0l-56-56a8,8,0,0,1,11.32-11.32L96,188.69,218.34,66.34a8,8,0,0,1,11.32,11.32Z"
                            }
                        }
                    }

                    IconButton {
                        visible: !proposal.saved
                        anchors.right: tick.left
                        y: 10
                        path: "M227.31,73.37,182.63,28.68a16,16,0,0,0-22.63,0L36.69,152A15.86,15.86,0,0,0,32,163.31V208a16,16,0,0,0,16,16H92.69A15.86,15.86,0,0,0,104,219.31L227.31,96a16,16,0,0,0,0-22.63ZM92.69,208H48V163.31l88-88L180.69,120ZM192,108.68,147.31,64l24-24L216,84.68Z"
                        name: qsTr("Edit card")
                        onClicked: {
                            editorBox.index = row.index
                            editorBox.open()
                        }
                    }

                    Column {
                        id: texts

                        y: 12
                        width: parent.width - (tick.visible ? 84 : 0)
                        spacing: 6

                        Text {
                            visible: row.lesson !== ""
                            width: parent.width
                            horizontalAlignment: Text.AlignLeft
                            elide: Text.ElideRight
                            text: qsTr("From %1").arg(Prose.isolated(row.lesson))
                            color: Theme.faintText
                            font.pixelSize: Theme.sizeSmall
                        }

                        ProseText {
                            width: parent.width
                            markdown: row.modelData.front
                            notation: proposal.notation
                            color: Theme.text
                            font.pixelSize: Theme.sizeBody
                            font.weight: Font.Medium
                            font.letterSpacing: Theme.tracking
                            lineHeight: Theme.bodyLineHeight
                            paragraphGap: Theme.paragraphGap
                        }

                        CardSide {
                            visible: !!scene || picture !== ""
                            width: parent.width
                            scene: row.modelData.frontScene ?? null
                            picture: row.modelData.frontPicture ?? ""
                            notation: proposal.notation
                        }

                        ProseText {
                            width: parent.width
                            markdown: row.modelData.back
                            notation: proposal.notation
                            color: Theme.secondText
                            font.pixelSize: Theme.sizeNote
                            lineHeight: Theme.sizeNote * 1.55
                            paragraphGap: Theme.paragraphGap
                        }

                        CardSide {
                            visible: !!scene || picture !== ""
                            width: parent.width
                            scene: row.modelData.backScene ?? null
                            picture: row.modelData.backPicture ?? ""
                            notation: proposal.notation
                        }

                        Text {
                            visible: (row.modelData.versions?.length ?? 0) > 0
                            width: parent.width
                            horizontalAlignment: Text.AlignLeft
                            text: qsTr("%n more versions with other numbers", "", row.modelData.versions?.length ?? 0)
                            color: Theme.faintText
                            font.pixelSize: Theme.sizeSmall
                        }
                    }
                }
            }

            Rectangle {
                width: parent.width
                height: 1
                color: Theme.line
            }

            Item {
                width: parent.width
                height: Math.max(note.implicitHeight, save.visible ? save.height : 0) + 14

                Text {
                    id: note

                    anchors.left: parent.left
                    anchors.right: save.visible ? save.left : parent.right
                    anchors.rightMargin: 16
                    anchors.bottom: parent.bottom
                    anchors.bottomMargin: save.visible ? (save.height - implicitHeight) / 2 : 0
                    horizontalAlignment: Text.AlignLeft
                    wrapMode: Text.Wrap
                    text: proposal.saved ? (proposal.subjectName ? qsTr("Saved %n cards to %1. They come back for review in a few days.", "", proposal.progress.saved).arg(Prose.isolated(proposal.subjectName))
                                                                                                                         : qsTr("Saved %n cards. They come back for review in a few days.", "", proposal.progress.saved))
                                         : qsTr("Untick the ones you don't want. Edit a card here, or say in the chat what to change.")
                    color: Theme.secondText
                    font.pixelSize: Theme.sizeSecond
                }

                Button {
                    id: save

                    visible: !proposal.saved
                    anchors.right: parent.right
                    anchors.bottom: parent.bottom
                    small: true
                    enabled: proposal.kept > 0
                    label: qsTr("Save %n cards", "", proposal.kept)
                    onClicked: proposal.changed(Object.assign({}, proposal.progress, { saved: proposal.kept }))
                }
            }
        }
    }

    Controls.Popup {
        id: editorBox

        property int index

        parent: Controls.Overlay.overlay
        anchors.centerIn: parent
        width: Math.min(920, parent.width - 48)
        height: Math.min(620, parent.height - 48)
        padding: 1
        modal: true
        focus: true
        closePolicy: Controls.Popup.NoAutoClose
        onOpened: editorLoader.item.open(proposal.cards[index], "")

        Controls.Overlay.modal: Rectangle {
            color: Theme.scrim
        }

        background: Rectangle {
            radius: Theme.radiusCard
            color: Theme.night
            border.color: Theme.surfaceInputLine
        }

        contentItem: Loader {
            id: editorLoader

            active: editorBox.visible
            focus: true

            sourceComponent: CardEditor {
                proposed: true
                focus: true
                proposedNotation: proposal.notation
                onClosed: editorBox.close()
                onSaved: fields => {
                    proposal.edited(editorBox.index, fields)
                    editorBox.close()
                }
            }
        }
    }
}
