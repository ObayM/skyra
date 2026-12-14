pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Controls.Basic as Controls
import QtQuick.Effects
import QtQml.Models

Rectangle {
    id: sidebar

    required property Library library
    readonly property alias strip: strip
    property string editing
    property bool showArchived

    signal searchLeft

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

    SkyStrip {
        id: strip

        width: parent.width
        height: 215
        sky: sidebar.library.constellation
        plan: sidebar.library.plans[sidebar.library.constellation] ?? null
    }

    Rectangle {
        anchors.right: parent.right
        width: 1
        height: parent.height
        color: Theme.line
    }

    Pressable {
        anchors.left: parent.left
        anchors.leftMargin: 20
        y: 20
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
                font.pixelSize: 18
                font.weight: Font.DemiBold
                font.letterSpacing: -0.36
            }
        }
    }

    Column {
        visible: sidebar.library.settingsOpen
        x: 10
        y: 138
        width: parent.width - 20
        spacing: 2

        NavRow {
            label: qsTr("Back to chats")
            icon: "M19 12H5M12 19l-7-7 7-7"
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
                { id: "account", label: qsTr("Account"), icon: "M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2M12 3a4 4 0 1 0 0 8 4 4 0 1 0 0-8z" },
                { id: "general", label: qsTr("General"), icon: "M21 4h-7M10 4H3M21 12h-9M8 12H3M21 20h-5M12 20H3M14 2v4M8 10v4M16 18v4" },
                { id: "appearance", label: qsTr("Appearance"), icon: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6z" },
                { id: "agents", label: qsTr("Agents"), icon: "M12 8V4H8M6 8h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM2 14h2M20 14h2M15 13v2M9 13v2" },
                { id: "keyboard", label: qsTr("Keyboard"), icon: "M4 6h16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zM6 10h.01M10 10h.01M14 10h.01M18 10h.01M8 14h8" },
                { id: "experimental", label: qsTr("Experimental"), icon: "M10 2v7.5L4.7 20.5a1 1 0 0 0 .9 1.5h12.8a1 1 0 0 0 .9-1.5L14 9.5V2M8.5 2h7M7 16h10" }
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

    MouseArea {
        id: search

        readonly property bool active: searchInput.activeFocus || searchInput.text !== ""

        visible: !sidebar.library.settingsOpen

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
            anchors.left: parent.left
            anchors.leftMargin: 10
            anchors.verticalCenter: parent.verticalCenter
            color: search.active ? Theme.text : Theme.secondText
            path: "M11 4a7 7 0 1 0 0 14 7 7 0 1 0 0-14zM20 20l-3.5-3.5"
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
                height: 44
                Accessible.role: Accessible.Button
                Accessible.name: sidebar.showArchived ? qsTr("Hide archived chats") : qsTr("Show archived chats")
                onClicked: sidebar.showArchived = !sidebar.showArchived

                Text {
                    anchors.left: parent.left
                    anchors.leftMargin: 10
                    anchors.bottom: parent.bottom
                    anchors.bottomMargin: 8
                    text: qsTr("Archived")
                    color: archivedToggle.containsMouse ? Theme.secondText : Theme.faintText
                    font.pixelSize: Theme.sizeSmall
                }

                Text {
                    anchors.right: chevron.left
                    anchors.rightMargin: 6
                    anchors.bottom: parent.bottom
                    anchors.bottomMargin: 8
                    text: sidebar.library.archived.count
                    color: Theme.faintText
                    font.pixelSize: Theme.sizeSmall
                    font.features: Theme.numbers
                }

                Icon {
                    id: chevron

                    anchors.right: parent.right
                    anchors.rightMargin: 8
                    anchors.bottom: parent.bottom
                    anchors.bottomMargin: 9
                    size: 14
                    color: Theme.faintText
                    path: "m9 6 6 6-6 6"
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

            width: chats.width
            height: 40
            hoverEnabled: true
            acceptedButtons: Qt.LeftButton | Qt.RightButton
            Accessible.role: Accessible.Button
            Accessible.name: header.folded ? qsTr("Show %1").arg(header.group) : qsTr("Hide %1").arg(header.group)
            onClicked: mouse => {
                if (header.editing)
                    return
                if (mouse.button === Qt.LeftButton)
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

            Row {
                visible: !header.editing
                anchors.left: parent.left
                anchors.leftMargin: 10
                anchors.bottom: parent.bottom
                anchors.bottomMargin: 4
                spacing: 4

                Text {
                    id: groupName

                    width: Math.min(implicitWidth, header.width - 20 - add.width - 18)
                    text: header.group
                    elide: Text.ElideRight
                    horizontalAlignment: Text.AlignLeft
                    color: header.containsMouse ? Theme.secondText : Theme.faintText
                    font.pixelSize: Theme.sizeSmall
                }

                Icon {
                    visible: header.folded || header.containsMouse
                    anchors.verticalCenter: groupName.verticalCenter
                    size: 12
                    color: Theme.faintText
                    path: "m9 6 6 6-6 6"
                    directional: true
                    rotation: header.folded ? 0 : LayoutMirroring.enabled ? -90 : 90
                }
            }

            SidebarRow.RowAction {
                id: add

                visible: header.mathly || header.subject !== "" && !header.editing && (header.containsMouse || add.containsMouse)
                anchors.right: parent.right
                anchors.rightMargin: 6
                anchors.bottom: parent.bottom
                path: "M12 5v14M5 12h14"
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
            anchors.left: parent.left
            anchors.leftMargin: 14
            anchors.right: subjectButton.left
            anchors.rightMargin: 8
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

            anchors.right: settings.left
            anchors.rightMargin: 4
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
                path: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM12 10v6M9 13h6"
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
                path: "M12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6zM12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"
            }
        }
    }
}
