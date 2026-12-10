pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Controls.Basic as Controls

Flickable {
    id: view

    required property Library library
    required property var prefs
    readonly property bool menuOpen: language.open
    readonly property int count: Books.books.length
    readonly property string folderLabel: Books.label(Books.folder)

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
        spacing: Theme.messageGap

        Text {
            topPadding: 28
            text: "Settings"
            color: Theme.text
            font.pixelSize: Theme.sizeTitle
            font.weight: Font.DemiBold
            font.letterSpacing: Theme.trackingTitle
        }

        Rectangle {
            width: parent.width
            height: rows.height
            radius: Theme.radiusCard
            color: Theme.surface
            border.color: Theme.surfaceLine

            Column {
                id: rows

                width: parent.width

                SettingsRow {
                    width: parent.width
                    first: true
                    label: "Agent"
                    detail: "Skyra uses the subscription you already have."
                    problem: Agent.status === "signed_out" ? `${Agent.name} is not signed in`
                           : Agent.status !== "missing" ? ""
                           : Agent.name === "Claude" ? "No supported agent installed. Install Claude, Codex or Gemini, then check again."
                           : `Skyra cannot find ${Agent.name} on this computer. Install ${Agent.name}, then check again.`

                    Row {
                        spacing: 10

                        Icon {
                            visible: Agent.status === "ready"
                            anchors.verticalCenter: parent.verticalCenter
                            path: "m5 12 5 5 9-10"
                        }

                        Text {
                            anchors.verticalCenter: parent.verticalCenter
                            text: Agent.name
                            color: Theme.text
                            font.pixelSize: Theme.sizeSecond
                        }

                        Rectangle {
                            visible: Agent.status === "checking"
                            anchors.verticalCenter: parent.verticalCenter
                            width: 72
                            height: 10
                            radius: 5
                            color: Theme.line
                        }

                        Button {
                            visible: Agent.status === "signed_out" || Agent.status === "missing"
                            anchors.verticalCenter: parent.verticalCenter
                            kind: "second"
                            small: true
                            label: Agent.status === "missing" ? "Check again" : "Sign in"
                            onClicked: Agent.status === "missing" ? Agent.check() : Agent.signIn()
                        }
                    }
                }

                SettingsRow {
                    width: parent.width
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

                SettingsRow {
                    width: parent.width
                    label: "Open the pad"

                    KeyHint {
                        key: "P"
                    }
                }
            }
        }
    }
}
