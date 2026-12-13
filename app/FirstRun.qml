pragma ComponentBehavior: Bound

import QtQuick

Rectangle {
    id: first

    required property Library library

    signal finished

    readonly property var subject: library.subjectOf(library.lastSubject)
    readonly property var ids: library.agentIds
    readonly property string signedIn: library.statusOf(library.defaultProvider) === "ready" ? library.defaultProvider : ids.find(id => library.statusOf(id) === "ready") ?? ""
    readonly property string signedOut: library.defaultProvider !== "api" && library.statusOf(library.defaultProvider) === "signed_out" ? library.defaultProvider : ids.find(id => id !== "api" && library.statusOf(id) === "signed_out") ?? ""
    readonly property bool ready: signedIn !== ""
    readonly property string status: ready ? "ready" : ids.some(id => library.statusOf(id) === "checking") ? "checking" : library.statusOf(library.defaultProvider) === "stopped" ? "stopped" : signedOut ? "signed_out" : "missing"

    color: Theme.night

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
            heading: qsTr("Your first subject")
            detail: first.subject ? qsTr("%1, %2").arg(first.subject.name).arg(ChatStore.label(first.subject.folder)) : qsTr("Optional. Make one for a course you take, or just ask anything.")
            trailing: Component {
                Button {
                    kind: "second"
                    label: qsTr("New subject")
                    onClicked: first.library.newSubject()
                }
            }
        }

        SetupRow {
            width: parent.width
            heading: qsTr("Your agent")
            loading: first.status === "checking"
            detail: {
                switch (first.status) {
                case "ready":
                    return qsTr("%1 is signed in on this computer.").arg(first.library.nameOf(first.signedIn))
                case "signed_out":
                    return qsTr("%1 is not signed in").arg(first.library.nameOf(first.signedOut))
                case "stopped":
                    return qsTr("Something went wrong on Skyra's side and your agents stopped.")
                default:
                    return qsTr("No supported agent installed. Install Claude, Codex or Gemini, then check again.")
                }
            }
            trailing: {
                switch (first.status) {
                case "ready":
                    return readyMark
                case "signed_out":
                    return signIn
                case "missing":
                case "stopped":
                    return checkAgain
                default:
                    return null
                }
            }

            Component {
                id: readyMark

                Row {
                    spacing: 6

                    Icon {
                        anchors.verticalCenter: parent.verticalCenter
                        path: "m5 12 5 5 9-10"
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
                id: checkAgain

                Button {
                    kind: "second"
                    label: first.status === "stopped" ? qsTr("Try again") : qsTr("Check again")
                    onClicked: Agent.check()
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
            text: qsTr("Sign in to an agent first")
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
