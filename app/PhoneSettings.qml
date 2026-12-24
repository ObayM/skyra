pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Shapes

Column {
    id: section

    required property Library library
    readonly property bool signedIn: Account.state === "signed_in"
    property var phones: []
    property var code: null
    property bool asking
    property string added
    property string problem
    property bool hasKey
    readonly property string problemLine: ({
        signed_out: qsTr("Your account signed out. Sign in again, then add your phone."),
        offline: qsTr("Skyra cannot reach its server. Check your connection and try again."),
        server: qsTr("Skyra cannot do that right now. Try again in a few minutes."),
        unsafe: qsTr("Skyra signed that phone out because it could not confirm this code. Try again with a new code.")
    })[problem] ?? ""

    spacing: 28

    function addPhone() {
        asking = true
        added = ""
        problem = ""
        Agent.phone({ op: "pair" })
    }

    function stop() {
        if (asking)
            Agent.phone({ op: "stop" })
        asking = false
        code = null
    }

    onVisibleChanged: {
        if (!visible)
            return stop()
        added = ""
        problem = ""
        const { key = "", preset = "" } = Agent.apiSetup()
        hasKey = key !== "" && preset !== "local"
        if (signedIn)
            Agent.phone({ op: "list" })
    }
    onSignedInChanged: if (!signedIn) stop()

    Timer {
        interval: 3000
        repeat: true
        running: section.visible && section.phones.some(phone => phone.apiKey === "asked")
        onTriggered: Agent.phone({ op: "list" })
    }

    Connections {
        target: Agent

        function onPhoneAnswered(answer) {
            if (answer.phones)
                section.phones = answer.phones
            if (answer.state === "failed")
                section.problem = answer.problem
            else if (!section.asking || !answer.state)
                return
            else if (answer.state === "code")
                return section.code = answer
            else
                section.added = answer.name
            section.asking = false
            section.code = null
        }
    }

    component Card: Rectangle {
        default property alias rows: list.data

        width: section.width
        height: list.height
        radius: Theme.radiusCard
        color: Theme.surface
        border.color: Theme.surfaceLine

        Column {
            id: list

            width: parent.width
        }
    }

    Card {
        SettingsRow {
            visible: !section.signedIn
            width: parent.width
            first: true
            label: qsTr("Skyra on your phone")
            detail: qsTr("Sign in first. Your cards and lessons reach your phone through your account.")

            Button {
                small: true
                label: qsTr("Sign in")
                onClicked: section.library.settingsTab = "account"
            }
        }

        SettingsRow {
            visible: section.signedIn
            width: parent.width
            first: true
            label: section.added ? qsTr("%1 is signed in").arg(`\u2068${section.added}\u2069`) : qsTr("Add a phone")
            detail: section.added ? qsTr("Your cards and lessons are on their way to it.") : qsTr("Review your cards and reread your lessons on your phone.")
            problem: section.problemLine

            Button {
                kind: section.code || section.phones.length || section.added ? "second" : "primary"
                small: true
                enabled: !section.asking || !!section.code
                label: section.code ? qsTr("Cancel") : section.added ? qsTr("Add another") : qsTr("Show code")
                onClicked: section.code ? section.stop() : section.addPhone()
            }
        }

        Item {
            visible: !!section.code
            width: parent.width
            height: paper.height + 36

            Rectangle {
                width: parent.width
                height: 1
                color: Theme.line
            }

            Rectangle {
                id: paper

                readonly property real module: section.code ? width / (section.code.size + 8) : 1

                anchors.left: parent.left
                anchors.leftMargin: 18
                y: 18
                width: 264
                height: width
                radius: Theme.radiusButton
                color: "white"
                border.color: Theme.surfaceLine
                Accessible.role: Accessible.Graphic
                Accessible.name: qsTr("Code to scan with your phone")

                Shape {
                    x: 4 * paper.module
                    y: 4 * paper.module

                    ShapePath {
                        scale: Qt.size(paper.module, paper.module)
                        strokeColor: "transparent"
                        fillColor: "black"

                        PathSvg {
                            path: section.code?.path ?? ""
                        }
                    }
                }
            }

            Text {
                anchors.left: paper.right
                anchors.leftMargin: 24
                anchors.right: parent.right
                anchors.rightMargin: 18
                anchors.verticalCenter: paper.verticalCenter
                horizontalAlignment: Text.AlignLeft
                wrapMode: Text.Wrap
                text: qsTr("Open Skyra on your phone, tap Scan code, and point the camera here. The code works once.")
                color: Theme.secondText
                font.pixelSize: Theme.sizeBody
                lineHeightMode: Text.FixedHeight
                lineHeight: Theme.bodyLineHeight
            }
        }
    }

    Card {
        visible: section.signedIn && section.phones.length > 0

        Repeater {
            model: section.phones

            SettingsRow {
                id: row

                required property var modelData
                required property int index

                width: parent.width
                first: index === 0
                label: modelData.name
                detail: modelData.apiKey === "asked" ? qsTr("Your API key reaches it when Skyra is open there.")
                      : modelData.apiKey === "kept" ? qsTr("Has your API key for when this computer is off.")
                      : qsTr("Added %1").arg(new Date(modelData.at).toLocaleDateString(Qt.locale(Language.current), "d MMMM").replace(/[٠-٩]/g, digit => digit.charCodeAt(0) - 0x660))

                Row {
                    spacing: 8

                    Button {
                        visible: section.hasKey
                        kind: "second"
                        small: true
                        enabled: row.modelData.apiKey !== "asked"
                        label: qsTr("Send API key")
                        onClicked: Agent.phone({ op: "key", device: row.modelData.device })
                    }

                    Button {
                        kind: "second"
                        small: true
                        label: qsTr("Remove")
                        onClicked: Agent.phone({ op: "remove", device: row.modelData.device })
                    }
                }
            }
        }
    }
}
