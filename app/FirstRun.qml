pragma ComponentBehavior: Bound

import QtQuick

Rectangle {
    id: first

    required property Library library

    signal finished
    signal folderWanted

    readonly property var subject: library.subjectOf(library.lastSubject)
    readonly property var ids: library.agentIds
    readonly property string signedIn: library.statusOf(library.defaultProvider) === "ready" ? library.defaultProvider : ids.find(id => library.statusOf(id) === "ready") ?? ""
    readonly property string signedOut: library.defaultProvider !== "api" && library.statusOf(library.defaultProvider) === "signed_out" ? library.defaultProvider : ids.find(id => id !== "api" && library.statusOf(id) === "signed_out") ?? ""
    readonly property bool ready: signedIn !== ""
    readonly property string status: ready ? "ready" : ids.some(id => library.statusOf(id) === "checking") ? "checking" : library.statusOf(library.defaultProvider) === "stopped" ? "stopped" : signedOut ? "signed_out" : "missing"
    readonly property var installs: [
        { id: "claude", name: "Claude", what: qsTr("Claude Code, with your Claude plan") },
        { id: "codex", name: "Codex", what: qsTr("Codex CLI, with your ChatGPT plan") },
        { id: "agy", name: "Gemini", what: qsTr("Antigravity CLI, with your Google account") }
    ]

    color: Theme.night

    Timer {
        interval: 3000
        repeat: true
        running: first.status === "missing"
        onTriggered: Agent.look()
    }

    StarField {
        anchors.fill: parent
    }

    Column {
        x: (parent.width - width) / 2
        y: Math.max(24, (parent.height - height) / 2 - 33)
        width: Math.min(480, parent.width - 48)
        spacing: 14

        Row {
            x: Language.rightToLeft ? parent.width - width : 0
            bottomPadding: 4
            spacing: 12
            LayoutMirroring.enabled: false
            LayoutMirroring.childrenInherit: true

            Star {
                anchors.verticalCenter: parent.verticalCenter
                size: 40
            }

            Text {
                anchors.verticalCenter: parent.verticalCenter
                text: "skyra"
                color: Theme.text
                font.pixelSize: Theme.sizeWordmarkFirstRun
                font.weight: Font.Bold
                font.letterSpacing: Theme.trackingWordmark
            }
        }

        Text {
            width: parent.width
            bottomPadding: 10
            horizontalAlignment: Text.AlignLeft
            wrapMode: Text.Wrap
            text: qsTr("Learn anything, with or without your own books.\nTwo things and you're in.")
            color: Theme.secondText
            font.pixelSize: Theme.sizeBody
            lineHeightMode: Text.FixedHeight
            lineHeight: Theme.bodyLineHeight
        }

        SetupRow {
            width: parent.width
            heading: qsTr("Your books")
            question: qsTr("No books with you?")
            answer: qsTr("Pick a course")
            onAnswered: {
                first.finished()
                first.library.openCourses()
            }
            detail: first.subject ? qsTr("%1, %2").arg(first.subject.name).arg(ChatStore.label(first.subject.folder)) : qsTr("Choose a folder and Skyra teaches from its pages.")
            trailing: Component {
                Button {
                    kind: "second"
                    label: qsTr("Choose folder")
                    onClicked: first.folderWanted()
                }
            }
        }

        SetupRow {
            visible: first.status !== "missing"
            width: parent.width
            heading: qsTr("Your agent")
            loading: first.status === "checking"
            detail: first.status === "ready" ? qsTr("%1 is signed in on this computer.").arg(first.library.nameOf(first.signedIn))
                  : first.status === "stopped" ? qsTr("Something went wrong on Skyra's side and your agents stopped.")
                  : qsTr("%1 is not signed in").arg(first.library.nameOf(first.signedOut))
            trailing: first.status === "ready" ? readyMark : first.status === "signed_out" ? signIn : first.status === "stopped" ? tryAgain : null

            Component {
                id: readyMark

                Row {
                    spacing: 6

                    Icon {
                        anchors.verticalCenter: parent.verticalCenter
                        path: "M229.66,77.66l-128,128a8,8,0,0,1-11.32,0l-56-56a8,8,0,0,1,11.32-11.32L96,188.69,218.34,66.34a8,8,0,0,1,11.32,11.32Z"
                    }

                    Text {
                        anchors.verticalCenter: parent.verticalCenter
                        text: qsTr("Ready")
                        color: Theme.secondText
                        font.pixelSize: Theme.sizeSecond
                    }
                }
            }

            Component {
                id: signIn

                Button {
                    kind: "second"
                    label: qsTr("Sign in")
                    onClicked: Agent.signIn(first.signedOut)
                }
            }

            Component {
                id: tryAgain

                Button {
                    kind: "second"
                    label: qsTr("Try again")
                    onClicked: Agent.check()
                }
            }

        }

        Rectangle {
            visible: first.status === "missing"
            width: parent.width
            height: installs.height + 34
            radius: Theme.radiusCard
            color: Theme.surface
            border.color: Theme.surfaceLine

            Column {
                id: installs

                x: 18
                y: 17
                width: parent.width - 36

                Text {
                    width: parent.width
                    horizontalAlignment: Text.AlignLeft
                    text: qsTr("Your agent")
                    color: Theme.text
                    font.pixelSize: Theme.sizeBody
                    font.weight: Font.Medium
                    font.letterSpacing: Theme.tracking
                    lineHeightMode: Text.FixedHeight
                    lineHeight: Theme.bodyLineHeight
                }

                Text {
                    width: parent.width
                    bottomPadding: 10
                    horizontalAlignment: Text.AlignLeft
                    wrapMode: Text.Wrap
                    text: qsTr("No agent is installed yet. Install one of these and Skyra finds it by itself.")
                    color: Theme.secondText
                    font.pixelSize: Theme.sizeSecond
                    lineHeightMode: Text.FixedHeight
                    lineHeight: 21
                }

                Repeater {
                    model: first.installs

                    Item {
                        id: install

                        required property var modelData

                        width: installs.width
                        height: 60

                        Rectangle {
                            width: parent.width
                            height: 1
                            color: Theme.line
                        }

                        AgentLogo {
                            anchors.left: parent.left
                            anchors.verticalCenter: parent.verticalCenter
                            provider: install.modelData.id
                            size: 20
                        }

                        Column {
                            anchors.left: parent.left
                            anchors.leftMargin: 34
                            anchors.right: installButton.left
                            anchors.rightMargin: 12
                            anchors.verticalCenter: parent.verticalCenter

                            Text {
                                width: parent.width
                                horizontalAlignment: Text.AlignLeft
                                text: install.modelData.name
                                color: Theme.text
                                font.pixelSize: Theme.sizeSecond
                                font.weight: Font.Medium
                            }

                            Text {
                                width: parent.width
                                horizontalAlignment: Text.AlignLeft
                                elide: Text.ElideRight
                                text: install.modelData.what
                                color: Theme.secondText
                                font.pixelSize: Theme.sizeSmall
                            }
                        }

                        Button {
                            id: installButton

                            anchors.right: parent.right
                            anchors.verticalCenter: parent.verticalCenter
                            kind: "second"
                            small: true
                            label: qsTr("Install")
                            Accessible.name: qsTr("Open the %1 install page").arg(install.modelData.name)
                            onClicked: Qt.openUrlExternally(first.library.installPages[install.modelData.id])
                        }
                    }
                }
            }
        }

        Button {
            width: parent.width
            implicitHeight: Math.round(Theme.sizeBody * 1.55 + 26)
            enabled: first.ready
            label: qsTr("Start learning")
            onClicked: first.finished()
        }

        Text {
            visible: first.status === "signed_out" || first.status === "missing"
            anchors.left: parent.left
            text: first.status === "missing" ? qsTr("Install an agent first") : qsTr("Sign in to an agent first")
            color: Theme.secondText
            font.pixelSize: Theme.sizeSecond
        }

        Button {
            visible: first.status === "signed_out" || first.status === "missing"
            kind: "ghost"
            small: true
            label: qsTr("Use API key")
            onClicked: {
                first.library.openSettings("agents")
                first.finished()
            }
        }

        Text {
            width: parent.width
            horizontalAlignment: Text.AlignLeft
            wrapMode: Text.Wrap
            text: qsTr("Skyra runs on the Claude, Codex or Gemini subscription you already have.")
            color: Theme.faintText
            font.pixelSize: Theme.sizeSmall
            lineHeightMode: Text.FixedHeight
            lineHeight: 21
        }
    }
}
