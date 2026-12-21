pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Controls.Basic as Controls
import QtQuick.Effects
import QtQml.Models

Rectangle {
    id: sidebar

    required property Library library
    property string learner
    signal personalize()
    property string editing
    property bool showArchived
    readonly property string folderIcon: "M216,72H131.31L104,44.69A15.86,15.86,0,0,0,92.69,40H40A16,16,0,0,0,24,56V200.62A15.4,15.4,0,0,0,39.38,216H216.89A15.13,15.13,0,0,0,232,200.89V88A16,16,0,0,0,216,72ZM40,56H92.69l16,16H40ZM216,200H40V88H216Z"
    readonly property string pinIcon: "M235.32,81.37,174.63,20.69a16,16,0,0,0-22.63,0L98.37,74.49c-10.66-3.34-35-7.37-60.4,13.14a16,16,0,0,0-1.29,23.78L85,159.71,42.34,202.34a8,8,0,0,0,11.32,11.32L96.29,171l48.29,48.29A16,16,0,0,0,155.9,224c.38,0,.75,0,1.13,0a15.93,15.93,0,0,0,11.64-6.33c19.64-26.1,17.75-47.32,13.19-60L235.33,104A16,16,0,0,0,235.32,81.37ZM224,92.69h0l-57.27,57.46a8,8,0,0,0-1.49,9.22c9.46,18.93-1.8,38.59-9.34,48.62L48,100.08c12.08-9.74,23.64-12.31,32.48-12.31A40.13,40.13,0,0,1,96.81,91a8,8,0,0,0,9.25-1.51L163.32,32,224,92.68Z"
    readonly property string chevronIcon: "M181.66,133.66l-80,80a8,8,0,0,1-11.32-11.32L164.69,128,90.34,53.66a8,8,0,0,1,11.32-11.32l80,80A8,8,0,0,1,181.66,133.66Z"
    readonly property string archiveIcon: "M224,48H32A16,16,0,0,0,16,64V88a16,16,0,0,0,16,16v88a16,16,0,0,0,16,16H208a16,16,0,0,0,16-16V104a16,16,0,0,0,16-16V64A16,16,0,0,0,224,48ZM208,192H48V104H208ZM224,88H32V64H224V88ZM96,136a8,8,0,0,1,8-8h48a8,8,0,0,1,0,16H104A8,8,0,0,1,96,136Z"

    signal searchLeft
    signal newChat

    component NavRow: Pressable {
        id: nav

        property string label
        property string icon
        property bool selected
        property bool directional

        width: parent.width
        height: 40
        pressScale: Theme.rowPressScale

        Rectangle {
            anchors.fill: parent
            radius: Theme.radiusRow
            color: nav.selected ? Theme.selected : nav.containsMouse ? Theme.hover : "transparent"

            Behavior on color {
                ColorAnimation {
                    duration: Theme.hoverDuration
                }
            }
        }

        Icon {
            anchors.left: parent.left
            anchors.leftMargin: 10
            anchors.verticalCenter: parent.verticalCenter
            color: nav.selected || nav.containsMouse ? Theme.text : Theme.secondText
            path: nav.icon
            directional: nav.directional
        }

        Text {
            anchors.left: parent.left
            anchors.leftMargin: 38
            anchors.verticalCenter: parent.verticalCenter
            text: nav.label
            color: nav.selected || nav.containsMouse ? Theme.text : Theme.secondText
            font.pixelSize: Theme.sizeBody
            font.weight: nav.selected ? Font.Medium : Font.Normal
        }
    }

    function focusSearch() {
        searchInput.forceActiveFocus()
        searchInput.selectAll()
    }

    width: Theme.sidebarWidth
    color: Theme.sidebar

    Rectangle {
        anchors.right: parent.right
        width: 1
        height: parent.height
        color: Theme.line
    }

    Pressable {
        anchors.left: parent.left
        anchors.leftMargin: 20
        y: 26
        width: wordmark.width
        height: 28
        onClicked: sidebar.library.goHome()

        Row {
            id: wordmark

            anchors.verticalCenter: parent.verticalCenter
            spacing: 9
            LayoutMirroring.enabled: false

            Star {
                anchors.verticalCenter: parent.verticalCenter
                size: 22
            }

            Text {
                anchors.verticalCenter: parent.verticalCenter
                text: "skyra"
                color: Theme.text
                font.pixelSize: 23
                font.weight: Font.DemiBold
                font.letterSpacing: -0.36
            }
        }
    }

    Pressable {
        id: profile

        anchors.right: parent.right
        anchors.rightMargin: 18
        y: 24
        width: 32
        height: 32
        Accessible.role: Accessible.Button
        Accessible.name: qsTr("Personalize")
        onClicked: sidebar.personalize()

        Rectangle {
            anchors.fill: parent
            radius: Theme.radiusButton
            color: profile.containsMouse ? Theme.surfaceInputLine : Theme.raised
        }

        Text {
            anchors.centerIn: parent
            text: sidebar.learner.charAt(0).toUpperCase()
            font.pixelSize: Theme.sizeBody
            font.weight: Font.DemiBold
            color: Theme.text
        }

        Star {
            visible: !sidebar.learner
            anchors.centerIn: parent
            size: 18
            color: Theme.text
        }
    }

    Column {
        visible: sidebar.library.settingsOpen
        x: 10
        y: 82
        width: parent.width - 20
        spacing: 2

        NavRow {
            label: qsTr("Back to chats")
            icon: "M224,128a8,8,0,0,1-8,8H59.31l58.35,58.34a8,8,0,0,1-11.32,11.32l-72-72a8,8,0,0,1,0-11.32l72-72a8,8,0,0,1,11.32,11.32L59.31,120H216A8,8,0,0,1,224,128Z"
            directional: true
            onClicked: sidebar.library.closeSettings()

            KeyHint {
                anchors.right: parent.right
                anchors.rightMargin: 10
                anchors.verticalCenter: parent.verticalCenter
                key: "Esc"
            }
        }

        Text {
            anchors.left: parent.left
            anchors.leftMargin: 10
            topPadding: 20
            bottomPadding: 8
            text: qsTr("Settings")
            color: Theme.faintText
            font.pixelSize: Theme.sizeSmall
        }

        Repeater {
            model: [
                { id: "account", label: qsTr("Account"), icon: "M128,24A104,104,0,1,0,232,128,104.11,104.11,0,0,0,128,24ZM74.08,197.5a64,64,0,0,1,107.84,0,87.83,87.83,0,0,1-107.84,0ZM96,120a32,32,0,1,1,32,32A32,32,0,0,1,96,120Zm97.76,66.41a79.66,79.66,0,0,0-36.06-28.75,48,48,0,1,0-59.4,0,79.66,79.66,0,0,0-36.06,28.75,88,88,0,1,1,131.52,0Z" },
                { id: "general", label: qsTr("General"), icon: "M128,80a48,48,0,1,0,48,48A48.05,48.05,0,0,0,128,80Zm0,80a32,32,0,1,1,32-32A32,32,0,0,1,128,160Zm109.94-52.79a8,8,0,0,0-3.89-5.4l-29.83-17-.12-33.62a8,8,0,0,0-2.83-6.08,111.91,111.91,0,0,0-36.72-20.67,8,8,0,0,0-6.46.59L128,41.85,97.88,25a8,8,0,0,0-6.47-.6A112.1,112.1,0,0,0,54.73,45.15a8,8,0,0,0-2.83,6.07l-.15,33.65-29.83,17a8,8,0,0,0-3.89,5.4,106.47,106.47,0,0,0,0,41.56,8,8,0,0,0,3.89,5.4l29.83,17,.12,33.62a8,8,0,0,0,2.83,6.08,111.91,111.91,0,0,0,36.72,20.67,8,8,0,0,0,6.46-.59L128,214.15,158.12,231a7.91,7.91,0,0,0,3.9,1,8.09,8.09,0,0,0,2.57-.42,112.1,112.1,0,0,0,36.68-20.73,8,8,0,0,0,2.83-6.07l.15-33.65,29.83-17a8,8,0,0,0,3.89-5.4A106.47,106.47,0,0,0,237.94,107.21Zm-15,34.91-28.57,16.25a8,8,0,0,0-3,3c-.58,1-1.19,2.06-1.81,3.06a7.94,7.94,0,0,0-1.22,4.21l-.15,32.25a95.89,95.89,0,0,1-25.37,14.3L134,199.13a8,8,0,0,0-3.91-1h-.19c-1.21,0-2.43,0-3.64,0a8.08,8.08,0,0,0-4.1,1l-28.84,16.1A96,96,0,0,1,67.88,201l-.11-32.2a8,8,0,0,0-1.22-4.22c-.62-1-1.23-2-1.8-3.06a8.09,8.09,0,0,0-3-3.06l-28.6-16.29a90.49,90.49,0,0,1,0-28.26L61.67,97.63a8,8,0,0,0,3-3c.58-1,1.19-2.06,1.81-3.06a7.94,7.94,0,0,0,1.22-4.21l.15-32.25a95.89,95.89,0,0,1,25.37-14.3L122,56.87a8,8,0,0,0,4.1,1c1.21,0,2.43,0,3.64,0a8.08,8.08,0,0,0,4.1-1l28.84-16.1A96,96,0,0,1,188.12,55l.11,32.2a8,8,0,0,0,1.22,4.22c.62,1,1.23,2,1.8,3.06a8.09,8.09,0,0,0,3,3.06l28.6,16.29A90.49,90.49,0,0,1,222.9,142.12Z" },
                { id: "appearance", label: qsTr("Appearance"), icon: "M200.77,53.89A103.27,103.27,0,0,0,128,24h-1.07A104,104,0,0,0,24,128c0,43,26.58,79.06,69.36,94.17A32,32,0,0,0,136,192a16,16,0,0,1,16-16h46.21a31.81,31.81,0,0,0,31.2-24.88,104.43,104.43,0,0,0,2.59-24A103.28,103.28,0,0,0,200.77,53.89Zm13,93.71A15.89,15.89,0,0,1,198.21,160H152a32,32,0,0,0-32,32,16,16,0,0,1-21.31,15.07C62.49,194.3,40,164,40,128a88,88,0,0,1,87.09-88h.9a88.35,88.35,0,0,1,88,87.25A88.86,88.86,0,0,1,213.81,147.6ZM140,76a12,12,0,1,1-12-12A12,12,0,0,1,140,76ZM96,100A12,12,0,1,1,84,88,12,12,0,0,1,96,100Zm0,56a12,12,0,1,1-12-12A12,12,0,0,1,96,156Zm88-56a12,12,0,1,1-12-12A12,12,0,0,1,184,100Z" },
                { id: "agents", label: qsTr("Agents"), icon: "M197.58,129.06,146,110l-19-51.62a15.92,15.92,0,0,0-29.88,0L78,110l-51.62,19a15.92,15.92,0,0,0,0,29.88L78,178l19,51.62a15.92,15.92,0,0,0,29.88,0L146,178l51.62-19a15.92,15.92,0,0,0,0-29.88ZM137,164.22a8,8,0,0,0-4.74,4.74L112,223.85,91.78,169A8,8,0,0,0,87,164.22L32.15,144,87,123.78A8,8,0,0,0,91.78,119L112,64.15,132.22,119a8,8,0,0,0,4.74,4.74L191.85,144ZM144,40a8,8,0,0,1,8-8h16V16a8,8,0,0,1,16,0V32h16a8,8,0,0,1,0,16H184V64a8,8,0,0,1-16,0V48H152A8,8,0,0,1,144,40ZM248,88a8,8,0,0,1-8,8h-8v8a8,8,0,0,1-16,0V96h-8a8,8,0,0,1,0-16h8V72a8,8,0,0,1,16,0v8h8A8,8,0,0,1,248,88Z" },
                { id: "keyboard", label: qsTr("Keyboard"), icon: "M180,144H160V112h20a36,36,0,1,0-36-36V96H112V76a36,36,0,1,0-36,36H96v32H76a36,36,0,1,0,36,36V160h32v20a36,36,0,1,0,36-36ZM160,76a20,20,0,1,1,20,20H160ZM56,76a20,20,0,0,1,40,0V96H76A20,20,0,0,1,56,76ZM96,180a20,20,0,1,1-20-20H96Zm16-68h32v32H112Zm68,88a20,20,0,0,1-20-20V160h20a20,20,0,0,1,0,40Z" },
                { id: "experimental", label: qsTr("Experimental"), icon: "M221.69,199.77,160,96.92V40h8a8,8,0,0,0,0-16H88a8,8,0,0,0,0,16h8V96.92L34.31,199.77A16,16,0,0,0,48,224H208a16,16,0,0,0,13.72-24.23ZM110.86,103.25A7.93,7.93,0,0,0,112,99.14V40h32V99.14a7.93,7.93,0,0,0,1.14,4.11L183.36,167c-12,2.37-29.07,1.37-51.75-10.11-15.91-8.05-31.05-12.32-45.22-12.81ZM48,208l28.54-47.58c14.25-1.74,30.31,1.85,47.82,10.72,19,9.61,35,12.88,48,12.88a69.89,69.89,0,0,0,19.55-2.7L208,208Z" }
            ].filter(section => section.id !== "account" || Account.available)

            NavRow {
                required property var modelData

                label: modelData.label
                icon: modelData.icon
                selected: sidebar.library.settingsTab === modelData.id
                onClicked: sidebar.library.settingsTab = modelData.id
            }
        }
    }

    Column {
        id: navigation

        visible: !sidebar.library.settingsOpen
        x: 10
        y: 76
        width: parent.width - 20
        spacing: 2

        NavRow {
            label: qsTr("Home")
            icon: "M128 20L20 112V232H104V156H152V232H236V112ZM128 42L220 120V216H168V140H88V216H36V120Z"
            selected: !sidebar.library.current && !sidebar.library.mapOpen && !sidebar.library.writing && !sidebar.library.browsing && !sidebar.library.subjectPage
            onClicked: sidebar.library.goHome()
        }

        NavRow {
            label: qsTr("My sky")
            icon: "M102 40Q113 123 196 134Q113 145 102 228Q91 145 8 134Q91 123 102 40ZM201 8Q206 46 244 51Q206 56 201 94Q196 56 158 51Q196 46 201 8Z"
            selected: !sidebar.library.current && sidebar.library.mapOpen && !sidebar.library.browsing
            onClicked: sidebar.library.openSky()
        }

        NavRow {
            id: newChat

            selected: !sidebar.library.current && sidebar.library.writing && !sidebar.library.subjectPage

            label: qsTr("New chat")
            icon: "M229.66,58.34l-32-32a8,8,0,0,0-11.32,0l-96,96A8,8,0,0,0,88,128v32a8,8,0,0,0,8,8h32a8,8,0,0,0,5.66-2.34l96-96A8,8,0,0,0,229.66,58.34ZM124.69,152H104V131.31l64-64L188.69,88ZM200,76.69,179.31,56,192,43.31,212.69,64ZM224,128v80a16,16,0,0,1-16,16H48a16,16,0,0,1-16-16V48A16,16,0,0,1,48,32h80a8,8,0,0,1,0,16H48V208H208V128a8,8,0,0,1,16,0Z"
            onClicked: sidebar.newChat()

            KeyHint {
                visible: newChat.containsMouse
                anchors.right: parent.right
                anchors.rightMargin: 10
                anchors.verticalCenter: parent.verticalCenter
                key: "Ctrl N"
            }
        }
    }

    MouseArea {
        id: search

        readonly property bool active: searchInput.activeFocus || searchInput.text !== ""

        visible: !sidebar.library.settingsOpen

        x: 10
        anchors.top: navigation.bottom
        anchors.topMargin: 2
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
            anchors.left: parent.left
            anchors.leftMargin: 10
            anchors.verticalCenter: parent.verticalCenter
            color: search.active ? Theme.text : Theme.secondText
            path: "M229.66,218.34l-50.07-50.06a88.11,88.11,0,1,0-11.31,11.31l50.06,50.07a8,8,0,0,0,11.32-11.32ZM40,112a72,72,0,1,1,72,72A72.08,72.08,0,0,1,40,112Z"
        }

        TextInput {
            id: searchInput

            anchors.left: parent.left
            anchors.leftMargin: 38
            anchors.verticalCenter: parent.verticalCenter
            width: parent.width - 48 - (slash.visible ? slash.width + 10 : 0)
            clip: true
            horizontalAlignment: TextInput.AlignLeft
            color: Theme.text
            selectionColor: Theme.selection
            selectedTextColor: Theme.text
            font.pixelSize: Theme.sizeBody
            Accessible.name: qsTr("Search")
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
                width: parent.width
                horizontalAlignment: Text.AlignLeft
                text: qsTr("Search")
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

        visible: !sidebar.library.settingsOpen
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

        header: Item {
            width: chats.width
            height: empty.visible ? empty.height + 24 : 0

            Text {
                id: empty

                readonly property string query: sidebar.library.query.trim()

                visible: chats.count === 0 && (query !== "" || sidebar.library.archived.count === 0)
                x: 10
                y: 12
                width: parent.width - 20
                wrapMode: Text.Wrap
                horizontalAlignment: Text.AlignLeft
                text: query ? qsTr("Nothing matches \"%1\". Try another word.").arg(query) : qsTr("Your chats appear here once you ask a question.")
                color: Theme.secondText
                font.pixelSize: Theme.sizeSmall
                lineHeightMode: Text.FixedHeight
                lineHeight: 20
            }
        }

        delegate: DelegateChooser {
            role: "kind"

            DelegateChoice {
                roleValue: "group"
                delegate: groupRow
            }

            DelegateChoice {
                roleValue: "chat"
                delegate: chatRow
            }
        }

        footer: Column {
            width: chats.width
            visible: sidebar.library.archived.count > 0

            Pressable {
                id: archivedToggle

                width: parent.width
                height: 38
                Accessible.role: Accessible.Button
                Accessible.name: sidebar.showArchived ? qsTr("Hide archived chats") : qsTr("Show archived chats")
                onClicked: sidebar.showArchived = !sidebar.showArchived

                Rectangle {
                    id: archivedPlate

                    anchors.bottom: parent.bottom
                    width: parent.width
                    height: 32
                    radius: Theme.radiusRow
                    color: archivedToggle.containsMouse ? Theme.hover : "transparent"

                    Behavior on color {
                        ColorAnimation {
                            duration: Theme.hoverDuration
                        }
                    }
                }

                Icon {
                    id: archivedIcon

                    anchors.left: parent.left
                    anchors.leftMargin: 10
                    anchors.verticalCenter: archivedPlate.verticalCenter
                    size: 16
                    color: archivedName.color
                    path: sidebar.archiveIcon
                }

                Text {
                    id: archivedName

                    anchors.left: archivedIcon.right
                    anchors.leftMargin: 10
                    anchors.verticalCenter: archivedPlate.verticalCenter
                    text: qsTr("Archived")
                    color: archivedToggle.containsMouse ? Theme.text : Theme.secondText
                    font.pixelSize: Theme.sizeSecond
                }

                Text {
                    anchors.right: chevron.left
                    anchors.rightMargin: 6
                    anchors.verticalCenter: archivedPlate.verticalCenter
                    text: sidebar.library.archived.count
                    color: Theme.faintText
                    font.pixelSize: Theme.sizeSmall
                    font.features: Theme.numbers
                }

                Icon {
                    id: chevron

                    anchors.right: parent.right
                    anchors.rightMargin: 8
                    anchors.verticalCenter: archivedPlate.verticalCenter
                    size: 14
                    color: Theme.faintText
                    path: "M181.66,133.66l-80,80a8,8,0,0,1-11.32-11.32L164.69,128,90.34,53.66a8,8,0,0,1,11.32-11.32l80,80A8,8,0,0,1,181.66,133.66Z"
                    directional: true
                    rotation: sidebar.showArchived ? (LayoutMirroring.enabled ? -90 : 90) : 0

                    Behavior on rotation {
                        NumberAnimation {
                            duration: Theme.hoverDuration
                        }
                    }
                }
            }

            Repeater {
                model: sidebar.showArchived ? sidebar.library.archived : null
                delegate: chatRow
            }
        }
    }

    Component {
        id: groupRow

        MouseArea {
            id: header

            required property string group
            required property string key
            required property bool folded
            required property string subject
            required property bool mathly
            readonly property bool editing: subject !== "" && sidebar.editing === subject
            readonly property bool selected: subject !== "" && sidebar.library.subjectPage === subject
            readonly property string foldName: folded ? qsTr("Show %1").arg(group) : qsTr("Hide %1").arg(group)

            width: chats.width
            height: 38
            hoverEnabled: true
            acceptedButtons: Qt.LeftButton | Qt.RightButton
            Accessible.role: Accessible.Button
            Accessible.name: subject ? group : foldName
            onClicked: mouse => {
                if (header.editing)
                    return
                if (mouse.button === Qt.LeftButton && header.subject)
                    sidebar.library.openSubject(header.subject)
                else if (mouse.button === Qt.LeftButton)
                    sidebar.library.fold(header.key)
                else if (header.subject)
                    sidebar.openMenu(header, mouse.x, mouse.y, sidebar.subjectActions(header.subject))
            }
            onEditingChanged: {
                if (!editing)
                    return
                field.text = group
                field.forceActiveFocus()
                field.selectAll()
            }

            Rectangle {
                id: plate

                anchors.bottom: parent.bottom
                width: parent.width
                height: 32
                radius: Theme.radiusRow
                color: header.selected ? Theme.selected : header.containsMouse && !header.editing ? Theme.hover : "transparent"

                Behavior on color {
                    ColorAnimation {
                        duration: Theme.hoverDuration
                    }
                }
            }

            Row {
                visible: !header.editing
                anchors.left: parent.left
                anchors.leftMargin: 10
                anchors.verticalCenter: plate.verticalCenter
                spacing: 10

                Icon {
                    anchors.verticalCenter: parent.verticalCenter
                    size: 16
                    color: groupName.color
                    path: header.key === "pinned" ? sidebar.pinIcon : header.key === "free" ? Theme.freeIcon : sidebar.folderIcon
                }

                Text {
                    id: groupName

                    anchors.verticalCenter: parent.verticalCenter
                    width: Math.min(implicitWidth, header.width - 68 - add.width - 18)
                    text: header.group
                    elide: Text.ElideRight
                    horizontalAlignment: Text.AlignLeft
                    color: header.selected || header.containsMouse ? Theme.text : Theme.secondText
                    font.pixelSize: Theme.sizeSecond
                }

                Icon {
                    visible: !header.subject && (header.folded || header.containsMouse)
                    anchors.verticalCenter: parent.verticalCenter
                    size: 12
                    color: Theme.faintText
                    path: sidebar.chevronIcon
                    directional: true
                    rotation: header.folded ? 0 : LayoutMirroring.enabled ? -90 : 90
                }

                Pressable {
                    id: foldButton

                    visible: header.subject !== "" && (header.folded || header.containsMouse || foldButton.containsMouse)
                    anchors.verticalCenter: parent.verticalCenter
                    width: 24
                    height: 32
                    Accessible.role: Accessible.Button
                    Accessible.name: header.foldName
                    onClicked: sidebar.library.fold(header.key)

                    Rectangle {
                        anchors.centerIn: parent
                        width: 24
                        height: 24
                        radius: Theme.radiusRow - 2
                        color: foldButton.containsMouse ? Theme.selected : "transparent"
                    }

                    Icon {
                        anchors.centerIn: parent
                        size: 12
                        color: foldButton.containsMouse ? Theme.text : Theme.faintText
                        path: sidebar.chevronIcon
                        directional: true
                        rotation: header.folded ? 0 : LayoutMirroring.enabled ? -90 : 90
                    }
                }
            }

            SidebarRow.RowAction {
                id: add

                visible: header.mathly || header.subject !== "" && !header.editing && (header.containsMouse || add.containsMouse)
                anchors.right: parent.right
                anchors.rightMargin: 6
                anchors.verticalCenter: plate.verticalCenter
                path: "M224,128a8,8,0,0,1-8,8H136v80a8,8,0,0,1-16,0V136H40a8,8,0,0,1,0-16h80V40a8,8,0,0,1,16,0v80h80A8,8,0,0,1,224,128Z"
                Accessible.name: header.mathly ? qsTr("Browse Mathly") : qsTr("New lesson")
                onClicked: {
                    if (header.mathly)
                        return sidebar.library.openMathly()
                    if (header.folded)
                        sidebar.library.fold(header.key)
                    sidebar.library.newLesson(header.subject)
                }
            }

            Rectangle {
                visible: header.editing
                x: 4
                anchors.bottom: parent.bottom
                width: parent.width - 8
                height: 30
                radius: Theme.radiusRow
                color: Theme.surface
                border.color: Theme.surfaceInputLineHover

                TextInput {
                    id: field

                    property bool cancelled

                    x: 6
                    width: parent.width - 12
                    anchors.verticalCenter: parent.verticalCenter
                    clip: true
                    color: Theme.text
                    selectionColor: Theme.selection
                    selectedTextColor: Theme.text
                    font.pixelSize: Theme.sizeSmall
                    Keys.onEscapePressed: {
                        cancelled = true
                        focus = false
                    }
                    onAccepted: focus = false
                    onActiveFocusChanged: {
                        if (activeFocus || !header.editing)
                            return
                        const named = !cancelled && text.trim() && text !== header.group ? text : ""
                        cancelled = false
                        sidebar.editing = ""
                        if (named)
                            sidebar.library.renameSubject(header.subject, named)
                    }
                }
            }
        }
    }

    Component {
        id: chatRow

        SidebarRow {
            id: row

            required property string chatId
            required property string title
            required property string updated
            required property string subject
            required property int page
            required property string topic
            required property string provider
            required property bool unseen
            required property string difficulty
            required property string examDetail
            readonly property var progress: Sky.progress(row.chatId, sidebar.library.plans[row.chatId] ?? null)

            width: chats.width
            heading: Prose.isolated(row.title)
            name: row.title
            detail: row.difficulty ? row.examDetail : row.subject ? sidebar.library.placeText(row.page, row.topic) : sidebar.library.ago(row.updated)
            exam: row.difficulty !== ""
            stars: row.progress.lit
            planned: row.progress.total
            selected: sidebar.library.current?.chatId === row.chatId && !sidebar.library.browsing
            agent: row.provider
            working: sidebar.library.live[row.chatId]?.busy ?? false
            unread: row.unseen
            editing: sidebar.editing === row.chatId
            onOpened: sidebar.library.openChat(row.chatId)
            onMenuWanted: (x, y) => sidebar.openMenu(row, x, y, sidebar.chatActions(row))
            onPinToggled: sidebar.library.pin(row.chatId, !row.pinned)
            onArchiveToggled: sidebar.library.archive(row.chatId, !row.archived)
            onRenamed: text => sidebar.library.rename(row.chatId, text)
            onEditEnded: sidebar.editing = ""
        }
    }

    function chatActions(row) {
        const id = row.chatId
        const pinned = row.pinned
        const archived = row.archived
        return [
            { label: qsTr("Rename"), act: () => rowMenu.renames = id },
            ...(archived ? [] : [{ label: pinned ? qsTr("Unpin") : qsTr("Pin"), act: () => sidebar.library.pin(id, !pinned) }]),
            { label: archived ? qsTr("Unarchive") : qsTr("Archive"), act: () => sidebar.library.archive(id, !archived) }
        ]
    }

    function subjectActions(id) {
        return [
            { label: qsTr("New lesson"), act: () => sidebar.library.newLesson(id) },
            { label: qsTr("Start exam"), act: () => sidebar.library.askExam(id, "") },
            { label: qsTr("Split into lessons"), act: () => sidebar.library.splitAgain(id) },
            { label: qsTr("Rename"), act: () => rowMenu.renames = id },
            { label: qsTr("Open folder"), act: () => sidebar.library.openFolder(id) },
            { label: qsTr("Open notes"), act: () => sidebar.library.openNotes(id) },
            { label: qsTr("Remove"), act: () => removal.ask(id) }
        ]
    }

    function openMenu(item, x, y, actions) {
        const at = item.mapToItem(sidebar, x, y)
        rowMenu.actions = actions
        rowMenu.x = LayoutMirroring.enabled ? Math.max(8, at.x - rowMenu.width) : Math.min(at.x, sidebar.width - rowMenu.width - 8)
        rowMenu.y = at.y
        rowMenu.open()
    }

    RemoveSubjectDialog {
        id: removal

        parent: Controls.Overlay.overlay
        anchors.centerIn: parent
        library: sidebar.library
    }

    Controls.Popup {
        id: rowMenu

        property var actions: []
        property string renames

        padding: 6
        focus: true
        closePolicy: Controls.Popup.CloseOnEscape | Controls.Popup.CloseOnPressOutside
        onClosed: {
            if (renames)
                sidebar.editing = renames
            renames = ""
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
        }

        exit: Transition {
            NumberAnimation {
                property: "opacity"
                to: 0
                duration: Theme.menuOutDuration
            }
        }

        contentItem: Column {
            Repeater {
                model: rowMenu.actions

                delegate: Pressable {
                    id: action

                    required property var modelData

                    width: 160
                    height: 36
                    pressScale: Theme.rowPressScale
                    Accessible.role: Accessible.MenuItem
                    Accessible.name: modelData.label
                    onClicked: {
                        rowMenu.close()
                        action.modelData.act()
                    }

                    Rectangle {
                        anchors.fill: parent
                        radius: Theme.radiusRow - 2
                        color: action.containsMouse ? Theme.hover : "transparent"
                    }

                    Text {
                        anchors.left: parent.left
                        anchors.leftMargin: 12
                        anchors.verticalCenter: parent.verticalCenter
                        text: action.modelData.label
                        color: Theme.text
                        font.pixelSize: Theme.sizeSecond
                    }
                }
            }
        }
    }

    Item {
        id: foot

        anchors.bottom: parent.bottom
        anchors.bottomMargin: 14
        width: parent.width
        height: 36

        Pressable {
            id: update

            visible: Updater.state !== "idle"
            anchors.left: subjectButton.right
            anchors.leftMargin: 8
            anchors.right: parent.right
            anchors.rightMargin: 14
            height: 36
            enabled: Updater.state !== "downloading"
            cursorShape: Qt.ArrowCursor
            Accessible.role: Accessible.Button
            Accessible.name: updateLabel.text
            onClicked: Updater.state === "ready" ? Updater.restart() : Updater.download()

            Rectangle {
                anchors.fill: parent
                radius: Theme.radiusRow
                color: update.containsMouse && update.enabled ? Theme.hover : "transparent"

                Behavior on color {
                    ColorAnimation {
                        duration: Theme.hoverDuration
                    }
                }
            }

            Text {
                id: updateLabel

                anchors.left: parent.left
                anchors.leftMargin: 10
                anchors.right: parent.right
                anchors.verticalCenter: parent.verticalCenter
                elide: Text.ElideRight
                text: Updater.state === "ready" ? qsTr("Restart to update")
                    : Updater.state === "downloading" ? qsTr("Downloading Skyra %1").arg(Updater.version)
                    : qsTr("Update to Skyra %1").arg(Updater.version)
                color: Updater.state === "ready" ? Theme.blueLight : Theme.secondText
                font.pixelSize: Theme.sizeSecond
            }
        }

        Pressable {
            id: subjectButton

            anchors.left: settings.right
            anchors.leftMargin: 4
            width: 36
            height: 36
            cursorShape: Qt.ArrowCursor
            Accessible.role: Accessible.Button
            Accessible.name: qsTr("New subject")
            onClicked: sidebar.library.newSubject()

            Rectangle {
                anchors.fill: parent
                radius: Theme.radiusRow
                color: subjectButton.containsMouse ? Theme.hover : "transparent"

                Behavior on color {
                    ColorAnimation {
                        duration: Theme.hoverDuration
                    }
                }
            }

            Icon {
                anchors.centerIn: parent
                color: subjectButton.containsMouse ? Theme.text : Theme.secondText
                path: "M216,72H131.31L104,44.69A15.86,15.86,0,0,0,92.69,40H40A16,16,0,0,0,24,56V200.62A15.4,15.4,0,0,0,39.38,216H216.89A15.13,15.13,0,0,0,232,200.89V88A16,16,0,0,0,216,72ZM92.69,56l16,16H40V56ZM216,200H40V88H216Zm-88-88a8,8,0,0,1,8,8v16h16a8,8,0,0,1,0,16H136v16a8,8,0,0,1-16,0V152H104a8,8,0,0,1,0-16h16V120A8,8,0,0,1,128,112Z"
            }
        }

        Pressable {
            id: settings

            anchors.left: parent.left
            anchors.leftMargin: 14
            width: 36
            height: 36
            cursorShape: Qt.ArrowCursor
            Accessible.role: Accessible.Button
            Accessible.name: qsTr("Settings")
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
                path: "M128,80a48,48,0,1,0,48,48A48.05,48.05,0,0,0,128,80Zm0,80a32,32,0,1,1,32-32A32,32,0,0,1,128,160Zm109.94-52.79a8,8,0,0,0-3.89-5.4l-29.83-17-.12-33.62a8,8,0,0,0-2.83-6.08,111.91,111.91,0,0,0-36.72-20.67,8,8,0,0,0-6.46.59L128,41.85,97.88,25a8,8,0,0,0-6.47-.6A112.1,112.1,0,0,0,54.73,45.15a8,8,0,0,0-2.83,6.07l-.15,33.65-29.83,17a8,8,0,0,0-3.89,5.4,106.47,106.47,0,0,0,0,41.56,8,8,0,0,0,3.89,5.4l29.83,17,.12,33.62a8,8,0,0,0,2.83,6.08,111.91,111.91,0,0,0,36.72,20.67,8,8,0,0,0,6.46-.59L128,214.15,158.12,231a7.91,7.91,0,0,0,3.9,1,8.09,8.09,0,0,0,2.57-.42,112.1,112.1,0,0,0,36.68-20.73,8,8,0,0,0,2.83-6.07l.15-33.65,29.83-17a8,8,0,0,0,3.89-5.4A106.47,106.47,0,0,0,237.94,107.21Zm-15,34.91-28.57,16.25a8,8,0,0,0-3,3c-.58,1-1.19,2.06-1.81,3.06a7.94,7.94,0,0,0-1.22,4.21l-.15,32.25a95.89,95.89,0,0,1-25.37,14.3L134,199.13a8,8,0,0,0-3.91-1h-.19c-1.21,0-2.43,0-3.64,0a8.08,8.08,0,0,0-4.1,1l-28.84,16.1A96,96,0,0,1,67.88,201l-.11-32.2a8,8,0,0,0-1.22-4.22c-.62-1-1.23-2-1.8-3.06a8.09,8.09,0,0,0-3-3.06l-28.6-16.29a90.49,90.49,0,0,1,0-28.26L61.67,97.63a8,8,0,0,0,3-3c.58-1,1.19-2.06,1.81-3.06a7.94,7.94,0,0,0,1.22-4.21l.15-32.25a95.89,95.89,0,0,1,25.37-14.3L122,56.87a8,8,0,0,0,4.1,1c1.21,0,2.43,0,3.64,0a8.08,8.08,0,0,0,4.1-1l28.84-16.1A96,96,0,0,1,188.12,55l.11,32.2a8,8,0,0,0,1.22,4.22c.62,1,1.23,2,1.8,3.06a8.09,8.09,0,0,0,3,3.06l28.6,16.29A90.49,90.49,0,0,1,222.9,142.12Z"
            }
        }
    }
}
