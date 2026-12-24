pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Controls.Basic as Controls

Flickable {
    id: view

    required property Library library
    required property var prefs
    readonly property bool menuOpen: theme.open || interfaceLanguage.open || language.open || zoom.open || padEdge.open || defaultChip.picking || apiCard.menuOpen || account.confirming
    readonly property string section: library.settingsTab

    component Group: Column {
        id: group

        property string label
        default property alias rows: list.data

        width: column.width
        spacing: 10

        Text {
            visible: group.label !== ""
            anchors.left: parent.left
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
        LayoutMirroring.enabled: false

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
            anchors.left: parent.left
            topPadding: 28
            text: ({ account: qsTr("Account"), phone: qsTr("Phone"), general: qsTr("General"), appearance: qsTr("Appearance"), agents: qsTr("Agents"), keyboard: qsTr("Keyboard"), experimental: qsTr("Experimental") })[view.section] ?? ""
            color: Theme.text
            font.pixelSize: Theme.sizeTitle
            font.weight: Font.DemiBold
            font.letterSpacing: Theme.trackingTitle
        }

        AccountSettings {
            id: account

            visible: view.section === "account"
            width: parent.width
            library: view.library
        }

        PhoneSettings {
            visible: view.section === "phone"
            width: parent.width
            library: view.library
        }

        Group {
            visible: view.section === "general"
            label: qsTr("Memory")

            SettingsRow {
                id: notes

                property bool failed

                width: parent.width
                first: true
                label: qsTr("What Skyra remembers")
                detail: qsTr("Free study notes, in %1. Each subject keeps its own notes in its folder.").arg(ChatStore.label(view.prefs.notesFile))
                problem: failed ? qsTr("Skyra could not open this file.") : ""

                Button {
                    kind: "second"
                    small: true
                    label: qsTr("Open file")
                    onClicked: {
                        const url = ChatStore.ensureFile(view.prefs.notesFile)
                        notes.failed = !url.toString() || !Qt.openUrlExternally(url)
                    }
                }
            }
        }

        Group {
            visible: view.section === "general"
            label: qsTr("Language")

            SettingsRow {
                width: parent.width
                first: true
                label: qsTr("Interface")
                detail: qsTr("The words and layout of Skyra.")

                Select {
                    id: interfaceLanguage

                    name: qsTr("Interface language")
                    value: Language.current
                    options: Language.all.map(language => ({ value: language.code, label: language.name }))
                    onPicked: value => view.prefs.interfaceLanguage = value
                }
            }

            SettingsRow {
                width: parent.width
                label: qsTr("Lessons")
                detail: qsTr("What the agent teaches in. Follow me takes the language of each lesson's first message.")

                Select {
                    id: language

                    name: qsTr("Teaching language")
                    value: view.prefs.language
                    options: [{ value: "follow", label: qsTr("Follow me") }].concat(Language.all.map(language => ({ value: language.code, label: language.name })))
                    onPicked: value => view.prefs.language = value
                }
            }

            SettingsRow {
                width: parent.width
                label: qsTr("Pronouns")

                Select {
                    name: qsTr("Pronouns")
                    value: view.prefs.pronouns
                    options: [{ value: "", label: qsTr("Not set") }, { value: "he", label: qsTr("He/him") }, { value: "she", label: qsTr("She/her") }, { value: "they", label: qsTr("They/them") }]
                    onPicked: value => view.prefs.pronouns = value
                }
            }
        }

        Group {
            visible: view.section === "general"
            label: qsTr("Teaching")

            SettingsRow {
                width: parent.width
                first: true
                label: qsTr("Guess before the answer")
                detail: qsTr("Ask me to predict before explaining.")

                Switch {
                    name: qsTr("Guess before the answer")
                    on: view.prefs.guessFirst
                    onToggled: view.prefs.guessFirst = !view.prefs.guessFirst
                }
            }

            SettingsRow {
                width: parent.width
                label: qsTr("Reviews a day")
                detail: qsTr("You can keep going after that.")

                Select {
                    name: qsTr("Reviews a day")
                    value: String(view.prefs.dailyReviews)
                    options: [10, 20, 30, 50, 100].map(count => ({ value: String(count), label: String(count) })).concat([{ value: "9999", label: qsTr("No limit") }])
                    onPicked: value => view.prefs.dailyReviews = Number(value)
                }
            }
        }

        Group {
            visible: view.section === "appearance"

            SettingsRow {
                width: parent.width
                first: true
                label: qsTr("Theme")
                detail: qsTr("Light, dark or the same as your computer.")

                Select {
                    id: theme

                    name: qsTr("Theme")
                    value: view.prefs.appearance
                    options: [{ value: "system", label: qsTr("Same as computer") }, { value: "light", label: qsTr("Light") }, { value: "dark", label: qsTr("Dark") }]
                    onPicked: value => view.prefs.appearance = value
                }
            }

            SettingsRow {
                width: parent.width
                label: qsTr("Zoom")
                detail: qsTr("Make everything bigger or smaller.")

                Select {
                    id: zoom

                    name: qsTr("Zoom")
                    value: view.prefs.zoom
                    options: view.prefs.zoomSteps.map(step => ({ value: String(step), label: step + "%" }))
                    onPicked: value => view.prefs.setZoom(Number(value))
                }
            }

            SettingsRow {
                width: parent.width
                label: qsTr("Motion")
                detail: qsTr("Springy movement and the star animation.")

                Switch {
                    name: qsTr("Motion")
                    on: view.prefs.motion
                    onToggled: view.prefs.motion = !view.prefs.motion
                }
            }

            SettingsRow {
                width: parent.width
                label: qsTr("Pad side")
                detail: qsTr("Where the pad opens in a lesson.")

                Select {
                    id: padEdge

                    name: qsTr("Pad side")
                    value: view.prefs.padOnRight ? "right" : "left"
                    options: [{ value: "left", label: qsTr("Left") }, { value: "right", label: qsTr("Right") }]
                    onPicked: value => view.prefs.padEdge = value
                }
            }
        }

        Group {
            visible: view.section === "agents"
            label: qsTr("New chats")

            SettingsRow {
                width: parent.width
                first: true
                label: qsTr("Default for new chats")
                detail: qsTr("A chat keeps its agent after the first message.")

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
                anchors.left: parent.left
                leftPadding: 2
                text: qsTr("Your agents")
                color: Theme.secondText
                font.pixelSize: Theme.sizeSmall
                font.weight: Font.Medium
            }

            Repeater {
                model: view.library.agentIds.filter(id => id !== "api")

                delegate: ProviderCard {
                    required property string modelData

                    width: parent.width
                    library: view.library
                    provider: modelData
                }
            }

            ApiCard {
                id: apiCard

                width: parent.width
                library: view.library
            }
        }

        Group {
            visible: view.section === "experimental"
            label: qsTr("Still being tried. They may change or go away.")

            SettingsRow {
                width: parent.width
                first: true
                label: "Mathly"
                detail: qsTr("Learn Mathly's courses, units and lessons here. Your agent uses them as a reference and teaches in its own way.")

                Switch {
                    name: "Mathly"
                    on: view.library.mathlyOn
                    onToggled: view.library.mathlyOn = !view.library.mathlyOn
                }
            }

            SettingsRow {
                visible: view.library.mathlyOn
                width: parent.width
                label: qsTr("Mathly account")
                detail: view.library.mathlySignedIn ? qsTr("Signed in. Add a course with New subject.") : view.library.mathlySigningIn ? qsTr("Skyra opened your browser. Finish signing in there.") : qsTr("Sign in to browse its courses.")
                problem: view.library.mathlyProblemText

                Button {
                    kind: view.library.mathlySignedIn || view.library.mathlySigningIn ? "second" : "primary"
                    small: true
                    label: view.library.mathlySignedIn ? qsTr("Sign out") : view.library.mathlySigningIn ? qsTr("Cancel") : qsTr("Sign in")
                    onClicked: view.library.mathlySignedIn || view.library.mathlySigningIn ? view.library.mathlySignOut() : view.library.mathlySignIn()
                }
            }
        }

        Group {
            visible: view.section === "keyboard"

            Repeater {
                model: [
                    { label: qsTr("New chat"), keys: ["Ctrl", "N"] },
                    { label: qsTr("Search chats"), keys: ["/"] },
                    { label: qsTr("Show or hide the sidebar"), keys: ["Ctrl", "B"] },
                    { label: qsTr("Send, or steer a running reply"), keys: ["Enter"] },
                    { label: qsTr("Queue a message to send after the reply"), keys: ["Ctrl", "Enter"] },
                    { label: qsTr("New line"), keys: ["Shift", "Enter"] },
                    { label: qsTr("Stop the reply"), keys: ["Esc"] },
                    { label: qsTr("Open or close the pad"), keys: ["P"] },
                    { label: qsTr("Undo on the pad"), keys: ["Ctrl", "Z"] },
                    { label: qsTr("Reviews: show the answer, then Good"), keys: ["Space"] },
                    { label: qsTr("Reviews: Again, Hard, Good, Easy"), keys: ["1", "2", "3", "4"] },
                    { label: qsTr("Reviews: undo the last card"), keys: ["Ctrl", "Z"] },
                    { label: qsTr("Reviews: edit, skip or ask about a card"), keys: ["E", "S", "A"] },
                    { label: qsTr("Zoom in"), keys: ["Ctrl", "="] },
                    { label: qsTr("Zoom out"), keys: ["Ctrl", "-"] },
                    { label: qsTr("Close settings"), keys: ["Esc"] }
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
