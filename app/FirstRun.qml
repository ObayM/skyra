pragma ComponentBehavior: Bound

import QtQuick

Rectangle {
    id: first

    required property Library library

    signal finished

    readonly property bool hasFolder: Books.folder !== ""
    readonly property int count: Books.books.length
    readonly property string folderLabel: Books.label(Books.folder)
    readonly property var ids: library.agentIds
    readonly property string signedIn: library.statusOf(library.defaultProvider) === "ready" ? library.defaultProvider : ids.find(id => library.statusOf(id) === "ready") ?? ""
    readonly property string signedOut: library.statusOf(library.defaultProvider) === "signed_out" ? library.defaultProvider : ids.find(id => library.statusOf(id) === "signed_out") ?? ""
    readonly property bool ready: signedIn !== ""
    readonly property string status: ready ? "ready" : ids.some(id => library.statusOf(id) === "checking") ? "checking" : signedOut ? "signed_out" : "missing"
    readonly property string folderText: {
        if (!hasFolder)
            return "Choose a folder of books"
        if (Books.missing)
            return `Skyra cannot find your books folder at ${folderLabel}. Put the folder back, or choose its new location.`
        if (Books.unreadable)
            return `Skyra cannot open your books folder at ${folderLabel}. Check that you can open it, or choose another folder.`
        if (!count)
            return `No PDF books in ${folderLabel}`
        return `${folderLabel}, ${count} ${count === 1 ? "book" : "books"} found`
    }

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
            bottomPadding: 4
            spacing: 12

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
            wrapMode: Text.Wrap
            text: "Learn anything, with or without your own books.\nTwo things and you're in."
            color: Theme.secondText
            font.pixelSize: Theme.sizeBody
            lineHeightMode: Text.FixedHeight
            lineHeight: Theme.bodyLineHeight
        }

        SetupRow {
            width: parent.width
            heading: "Your folder"
            detail: first.folderText
            loading: first.hasFolder && !Books.scanned
            trailing: Component {
                Button {
                    kind: "second"
                    label: first.count ? "Change" : "Choose folder"
                    onClicked: first.library.chooseFolder()
                }
            }
        }

        SetupRow {
            width: parent.width
            heading: "Your agent"
            loading: first.status === "checking"
            detail: {
                switch (first.status) {
                case "ready":
                    return `${first.library.nameOf(first.signedIn)} is signed in on this computer.`
                case "signed_out":
                    return `${first.library.nameOf(first.signedOut)} is not signed in`
                default:
                    return "No supported agent installed. Install Claude, Codex or Gemini, then check again."
                }
            }
            trailing: {
                switch (first.status) {
                case "ready":
                    return readyMark
                case "signed_out":
                    return signIn
                case "missing":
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
                        text: "Ready"
                        color: Theme.secondText
                        font.pixelSize: Theme.sizeSecond
                    }
                }
            }

            Component {
                id: signIn

                Button {
                    kind: "second"
                    label: "Sign in"
                    onClicked: Agent.signIn(first.signedOut)
                }
            }

            Component {
                id: checkAgain

                Button {
                    kind: "second"
                    label: "Check again"
                    onClicked: Agent.check()
                }
            }
        }

        Button {
            width: parent.width
            implicitHeight: Math.round(Theme.sizeBody * 1.55 + 26)
            enabled: first.ready
            label: first.hasFolder ? "Open my folder" : "Start learning"
            onClicked: first.finished()
        }

        Text {
            visible: !first.ready && first.status !== "checking"
            text: "Sign in to an agent first"
            color: Theme.secondText
            font.pixelSize: Theme.sizeSecond
        }

        Text {
            width: parent.width
            wrapMode: Text.Wrap
            text: "Skyra runs on the Claude, Codex or Gemini subscription you already have."
            color: Theme.faintText
            font.pixelSize: Theme.sizeSmall
            lineHeightMode: Text.FixedHeight
            lineHeight: 21
        }
    }
}
