pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Controls.Basic as Controls

Flickable {
    id: view

    required property Library library
    required property var prefs
    readonly property bool menuOpen: language.open || zoom.open || defaultChip.picking
    readonly property int count: Books.books.length
    readonly property string folderLabel: Books.label(Books.folder)
    readonly property string section: library.settingsTab

    component Group: Column {
        id: group

        property string label
        default property alias rows: list.data

        width: column.width
        spacing: 10

        Text {
            visible: group.label !== ""
            leftPadding: 2
            text: group.label
            color: Theme.secondText
            font.pixelSize: Theme.sizeSmall
        }

        Rectangle {
            width: parent.width
            height: list.height
            radius: Theme.radiusCard
            color: Theme.surface
            border.color: Theme.surfaceLine

            Column {
                id: list

                width: parent.width
            }
        }
    }

    component KeyCombo: Row {
        property var keys: []

        spacing: 4

        Repeater {
            model: parent.keys

            KeyHint {
                required property string modelData

                key: modelData
            }
        }
    }

    contentHeight: column.height + 96
    clip: true
    boundsBehavior: Flickable.StopAtBounds
    acceptedButtons: Qt.NoButton

    Controls.ScrollBar.vertical: ScrollThumb {}

    Column {
        id: column

        x: (view.width - width) / 2
        y: 8
        width: Math.min(Theme.columnWidth, view.width - 2 * Theme.sideGutter)
        spacing: 28

        Text {
            topPadding: 28
            text: ({ general: "General", appearance: "Appearance", agents: "Agents", keyboard: "Keyboard" })[view.section] ?? ""
            color: Theme.text
            font.pixelSize: Theme.sizeTitle
            font.weight: Font.DemiBold
            font.letterSpacing: Theme.trackingTitle
        }

        Group {
            visible: view.section === "general"
            label: "Your books"

            SettingsRow {
                width: parent.width
                first: true
                label: "Your folder"
                loading: Books.folder !== "" && !Books.scanned
                detail: {
                    if (!Books.folder)
                        return "Choose a folder of books"
                    if (Books.missing || Books.unreadable)
                        return ""
                    if (!view.count)
                        return `No PDF books in ${view.folderLabel}`
                    return `${view.folderLabel}, ${view.count} ${view.count === 1 ? "book" : "books"} found`
                }
                problem: Books.missing ? `Skyra cannot find your books folder at ${view.folderLabel}. Put the folder back, or choose its new location.`
                       : Books.unreadable ? `Skyra cannot open your books folder at ${view.folderLabel}. Check the folder on your computer, or choose another folder.`
                       : ""

                Button {
                    kind: "second"
                    small: true
                    label: view.count ? "Change" : "Choose folder"
                    onClicked: view.library.chooseFolder()
                }
            }

            SettingsRow {
                width: parent.width
                label: "Notes in my folder"
                detail: "Keep what Skyra remembers as plain files next to my books."

                Switch {
                    name: "Notes in my folder"
                    on: view.prefs.notesInFolder
                    onToggled: view.prefs.notesInFolder = !view.prefs.notesInFolder
                }
            }

            SettingsRow {
                id: notes

                property bool failed

                width: parent.width
                label: "What Skyra remembers"
                detail: Books.label(view.prefs.notesFile)
                problem: failed ? "Skyra could not open this file." : ""

                Button {
                    kind: "second"
                    small: true
                    label: "Open file"
                    onClicked: {
                        const url = ChatStore.ensureFile(view.prefs.notesFile)
                        notes.failed = !url.toString() || !Qt.openUrlExternally(url)
                    }
                }

                Connections {
                    target: view.prefs

                    function onNotesFileChanged() {
                        notes.failed = false
                    }
                }
            }
        }

        Group {
            visible: view.section === "general"
            label: "Teaching"

            SettingsRow {
                width: parent.width
                first: true
                label: "Language"
                detail: "The agent answers in the language you write in."

                Select {
                    id: language

                    name: "Language"
                    value: view.prefs.language
                    options: [
                        { value: "follow", label: "Follow me" },
                        { value: "en", label: "English" },
                        { value: "ar", label: "العربية" }
                    ]
                    onPicked: value => view.prefs.language = value
                }
            }

            SettingsRow {
                width: parent.width
                label: "Guess before the answer"
                detail: "Ask me to predict before explaining."

                Switch {
                    name: "Guess before the answer"
                    on: view.prefs.guessFirst
                    onToggled: view.prefs.guessFirst = !view.prefs.guessFirst
                }
            }
        }

        Group {
            visible: view.section === "appearance"

            SettingsRow {
                width: parent.width
                first: true
                label: "Zoom"
                detail: "Make everything bigger or smaller."

                Select {
                    id: zoom

                    name: "Zoom"
                    value: view.prefs.zoom
                    options: view.prefs.zoomSteps.map(step => ({ value: String(step), label: step + "%" }))
                    onPicked: value => view.prefs.setZoom(Number(value))
                }
            }

            SettingsRow {
                width: parent.width
                label: "Motion"
                detail: "Springy movement and the star animation."

                Switch {
                    name: "Motion"
                    on: view.prefs.motion
                    onToggled: view.prefs.motion = !view.prefs.motion
                }
            }
        }

        Group {
            visible: view.section === "agents"
            label: "New chats"

            SettingsRow {
                width: parent.width
                first: true
                label: "Default for new chats"
                detail: "A chat keeps its agent after the first message."

                AgentChip {
                    id: defaultChip

                    library: view.library
                    provider: view.library.defaultProvider
                    model: view.library.defaultModel
                    effort: view.library.defaultEffort
                    outlined: true
                    below: true
                    onChosen: choice => view.library.setDefault(choice)
                }
            }
        }

        Column {
            visible: view.section === "agents"
            width: parent.width
            spacing: 10

            Text {
                leftPadding: 2
                text: "Your agents"
                color: Theme.secondText
                font.pixelSize: Theme.sizeSmall
                font.weight: Font.Medium
            }

            Repeater {
                model: view.library.agentIds

                delegate: ProviderCard {
                    required property string modelData

                    width: parent.width
                    library: view.library
                    provider: modelData
                }
            }
        }

        Group {
            visible: view.section === "keyboard"

            Repeater {
                model: [
                    { label: "New chat", keys: ["Ctrl", "N"] },
                    { label: "Search chats", keys: ["/"] },
                    { label: "Send, or steer a reply that's running", keys: ["Enter"] },
                    { label: "Queue a message until the reply ends", keys: ["Ctrl", "Enter"] },
                    { label: "New line", keys: ["Shift", "Enter"] },
                    { label: "Stop the reply", keys: ["Esc"] },
                    { label: "Open or close the pad", keys: ["P"] },
                    { label: "Undo on the pad", keys: ["Ctrl", "Z"] },
                    { label: "Zoom in", keys: ["Ctrl", "="] },
                    { label: "Zoom out", keys: ["Ctrl", "-"] },
                    { label: "Close settings", keys: ["Esc"] }
                ]

                SettingsRow {
                    id: shortcut

                    required property var modelData
                    required property int index

                    width: parent.width
                    first: index === 0
                    label: modelData.label

                    KeyCombo {
                        keys: shortcut.modelData.keys
                    }
                }
            }
        }
    }
}
