pragma ComponentBehavior: Bound

import QtQuick

Rectangle {
    id: sidebar

    required property Library library
    readonly property alias strip: strip

    signal searchLeft

    function focusSearch() {
        searchInput.forceActiveFocus()
        searchInput.selectAll()
    }

    width: Theme.sidebarWidth
    color: Theme.sidebar

    SkyStrip {
        id: strip

        width: parent.width
        height: 215
        sky: sidebar.library.constellation
    }

    Rectangle {
        anchors.right: parent.right
        width: 1
        height: parent.height
        color: Theme.line
    }

    Pressable {
        x: 20
        y: 20
        width: wordmark.width
        height: 28
        onClicked: sidebar.library.goHome()

        Row {
            id: wordmark

            anchors.verticalCenter: parent.verticalCenter
            spacing: 9

            Star {
                anchors.verticalCenter: parent.verticalCenter
                size: 22
            }

            Text {
                anchors.verticalCenter: parent.verticalCenter
                text: "skyra"
                color: Theme.text
                font.pixelSize: 18
                font.weight: Font.DemiBold
                font.letterSpacing: -0.36
            }
        }
    }

    MouseArea {
        id: search

        readonly property bool active: searchInput.activeFocus || searchInput.text !== ""

        x: 10
        y: 138
        width: parent.width - 20
        height: 43
        hoverEnabled: true
        cursorShape: Qt.IBeamCursor
        onPressed: searchInput.forceActiveFocus()

        Rectangle {
            anchors.fill: parent
            radius: Theme.radiusRow
            color: search.active || search.containsMouse ? Theme.hover : "transparent"

            Behavior on color {
                ColorAnimation {
                    duration: Theme.hoverDuration
                }
            }
        }

        Icon {
            x: 10
            anchors.verticalCenter: parent.verticalCenter
            color: search.active ? Theme.text : Theme.secondText
            path: "M11 4a7 7 0 1 0 0 14 7 7 0 1 0 0-14zM20 20l-3.5-3.5"
        }

        TextInput {
            id: searchInput

            x: 38
            anchors.verticalCenter: parent.verticalCenter
            width: parent.width - x - 10 - (slash.visible ? slash.width + 10 : 0)
            clip: true
            color: Theme.text
            selectionColor: Theme.selection
            selectedTextColor: Theme.text
            font.pixelSize: Theme.sizeBody
            Accessible.name: "Search"
            onTextChanged: sidebar.library.query = text
            Keys.onShortcutOverride: event => event.accepted = event.key === Qt.Key_Escape
            Keys.onEscapePressed: {
                if (text) {
                    clear()
                    return
                }
                focus = false
                sidebar.searchLeft()
            }

            Text {
                visible: !searchInput.text && !searchInput.preeditText
                text: "Search"
                color: Theme.secondText
                font: searchInput.font
            }
        }

        KeyHint {
            id: slash

            visible: !search.active
            anchors.right: parent.right
            anchors.rightMargin: 10
            anchors.verticalCenter: parent.verticalCenter
            key: "/"
        }
    }

    ListView {
        id: chats

        anchors {
            top: search.bottom
            bottom: foot.top
            left: parent.left
            right: parent.right
            leftMargin: 10
            rightMargin: 10
            bottomMargin: 8
        }
        clip: true
        spacing: 4
        boundsBehavior: Flickable.StopAtBounds
        acceptedButtons: Qt.NoButton
        model: sidebar.library.recent

        section.property: "group"
        section.delegate: Item {
            id: label

            required property string section

            width: chats.width
            height: 44

            Text {
                x: 10
                anchors.bottom: parent.bottom
                anchors.bottomMargin: 8
                width: parent.width - 20
                text: label.section
                elide: Text.ElideMiddle
                color: Theme.faintText
                font.pixelSize: Theme.sizeSmall
            }
        }

        Text {
            visible: chats.count === 0
            x: 10
            y: 12
            width: chats.width - 20
            wrapMode: Text.Wrap
            text: sidebar.library.query.trim() ? `Nothing matches "${sidebar.library.query.trim()}". Try another word.`
                : "Your chats appear here once you ask a question or open a book."
            color: Theme.secondText
            font.pixelSize: Theme.sizeSmall
            lineHeightMode: Text.FixedHeight
            lineHeight: 20
        }

        delegate: SidebarRow {
            id: row

            required property string chatId
            required property string title
            required property string updated
            required property string book
            required property string bookTitle
            required property int page
            required property string topic

            width: chats.width
            heading: Prose.isolated(row.title || row.bookTitle)
            detail: row.book ? sidebar.library.placeText(row.page, row.topic) : sidebar.library.ago(row.updated)
            stars: Sky.count(star => star.chat === row.chatId)
            selected: sidebar.library.current?.chatId === row.chatId
            onClicked: sidebar.library.openChat(row.chatId)
        }
    }

    Item {
        id: foot

        anchors.bottom: parent.bottom
        anchors.bottomMargin: 14
        width: parent.width
        height: 36

        Pressable {
            id: folderButton

            anchors.right: settings.left
            anchors.rightMargin: 4
            width: 36
            height: 36
            cursorShape: Qt.ArrowCursor
            Accessible.role: Accessible.Button
            Accessible.name: "Choose folder"
            onClicked: sidebar.library.chooseFolder()

            Rectangle {
                anchors.fill: parent
                radius: Theme.radiusRow
                color: folderButton.containsMouse ? Theme.hover : "transparent"

                Behavior on color {
                    ColorAnimation {
                        duration: Theme.hoverDuration
                    }
                }
            }

            Icon {
                anchors.centerIn: parent
                color: folderButton.containsMouse ? Theme.text : Theme.secondText
                path: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"
            }
        }

        Pressable {
            id: settings

            anchors.right: parent.right
            anchors.rightMargin: 14
            width: 36
            height: 36
            cursorShape: Qt.ArrowCursor
            Accessible.role: Accessible.Button
            Accessible.name: "Settings"
            onClicked: sidebar.library.settingsOpen ? sidebar.library.closeSettings() : sidebar.library.openSettings()

            Rectangle {
                anchors.fill: parent
                radius: Theme.radiusRow
                color: sidebar.library.settingsOpen ? Theme.selected : settings.containsMouse ? Theme.hover : "transparent"

                Behavior on color {
                    ColorAnimation {
                        duration: Theme.hoverDuration
                    }
                }
            }

            Icon {
                anchors.centerIn: parent
                color: settings.containsMouse || sidebar.library.settingsOpen ? Theme.text : Theme.secondText
                path: "M12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6zM12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"
            }
        }
    }
}
