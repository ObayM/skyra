pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Effects
import QtQuick.Controls.Basic as Controls

Controls.Popup {
    id: picker

    required property Library library
    property string provider
    property string model
    property string effort
    property bool locked
    property string viewing
    property string query

    readonly property string viewedStatus: library.statusOf(viewing)
    readonly property bool usable: viewedStatus !== "signed_out" && viewedStatus !== "missing"
    readonly property var viewedModels: library.modelsOf(viewing)
    readonly property var shown: viewedModels.filter(m => !query.trim() || m.name.toLowerCase().includes(query.trim().toLowerCase()))
    readonly property var current: library.modelsOf(provider).find(m => m.id === model) ?? null
    readonly property bool reasoning: viewing === provider && usable && (current?.efforts.length ?? 0) > 0

    signal chosen(var choice)

    function levelName(level) {
        return { none: qsTr("None"), minimal: qsTr("Minimal"), low: qsTr("Low"), medium: qsTr("Medium"), high: qsTr("High"), xhigh: qsTr("Extra high"), max: qsTr("Max") }[level] ?? level.charAt(0).toUpperCase() + level.slice(1)
    }

    function pick(id) {
        chosen(library.choiceFor(viewing, id, viewing === provider ? effort : ""))
    }

    padding: 0
    focus: true
    closePolicy: Controls.Popup.CloseOnEscape | Controls.Popup.CloseOnPressOutside
    transformOrigin: y < 0 ? (Language.rightToLeft ? Controls.Popup.BottomRight : Controls.Popup.BottomLeft) : Language.rightToLeft ? Controls.Popup.TopLeft : Controls.Popup.TopRight
    onAboutToShow: {
        viewing = provider
        query = ""
    }
    onOpened: search.forceActiveFocus()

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
        NumberAnimation {
            property: "scale"
            from: Theme.motion ? 0.98 : 1
            to: 1
            duration: Theme.menuInDuration
            easing.type: Easing.Bezier
            easing.bezierCurve: Theme.ease
        }
    }

    exit: Transition {
        NumberAnimation {
            property: "opacity"
            to: 0
            duration: Theme.menuOutDuration
        }
    }

    contentItem: Row {
        Column {
            id: rail

            padding: 6
            spacing: 4

            Repeater {
                model: picker.library.agentIds

                delegate: Pressable {
                    id: agent

                    required property string modelData
                    readonly property bool allowed: !picker.locked || modelData === picker.provider
                    readonly property string status: picker.library.statusOf(modelData)

                    width: 44
                    height: 44
                    enabled: allowed
                    cursorShape: allowed ? Qt.PointingHandCursor : Qt.ArrowCursor
                    Accessible.role: Accessible.PageTab
                    Accessible.name: picker.library.nameOf(modelData)
                    Accessible.description: allowed ? "" : qsTr("Switch agents after this reply.")
                    onClicked: {
                        picker.viewing = modelData
                        picker.query = ""
                    }

                    Rectangle {
                        anchors.fill: parent
                        radius: Theme.radiusRow
                        color: picker.viewing === agent.modelData ? Theme.selected : agent.containsMouse ? Theme.hover : "transparent"
                    }

                    Rectangle {
                        visible: agent.modelData === picker.provider
                        anchors.left: parent.left
                        anchors.leftMargin: -4
                        anchors.verticalCenter: parent.verticalCenter
                        width: 2
                        height: 18
                        radius: 1
                        color: Theme.blue
                    }

                    AgentLogo {
                        anchors.centerIn: parent
                        provider: agent.modelData
                        size: 22
                        opacity: agent.allowed && agent.status !== "signed_out" && agent.status !== "missing" ? 1 : 0.35
                    }
                }
            }
        }

        Rectangle {
            width: 1
            height: Math.max(rail.height, middle.height, levels.visible ? levels.height : 0)
            color: Theme.line
        }

        Column {
            id: middle

            width: 272
            padding: 8
            spacing: 6

            Rectangle {
                width: parent.width - 16
                height: 36
                radius: Theme.radiusRow
                color: Theme.surface
                border.color: search.activeFocus ? Theme.blueLight : Theme.inputLine

                Icon {
                    anchors.left: parent.left
                    anchors.leftMargin: 10
                    anchors.verticalCenter: parent.verticalCenter
                    path: "M229.66,218.34l-50.07-50.06a88.11,88.11,0,1,0-11.31,11.31l50.06,50.07a8,8,0,0,0,11.32-11.32ZM40,112a72,72,0,1,1,72,72A72.08,72.08,0,0,1,40,112Z"
                }

                TextInput {
                    id: search

                    anchors.left: parent.left
                    anchors.leftMargin: 36
                    width: parent.width - 46
                    anchors.verticalCenter: parent.verticalCenter
                    horizontalAlignment: TextInput.AlignLeft
                    text: picker.query
                    color: Theme.text
                    font.pixelSize: Theme.sizeSecond
                    selectionColor: Theme.selection
                    clip: true
                    Accessible.name: qsTr("Search models")
                    onTextEdited: picker.query = text
                    Keys.onReturnPressed: {
                        if (!picker.usable || !picker.shown.length)
                            return
                        picker.pick(picker.shown[0].id)
                        picker.close()
                    }

                    Text {
                        visible: !search.text && !search.preeditText
                        width: parent.width
                        horizontalAlignment: Text.AlignLeft
                        text: qsTr("Search models")
                        color: Theme.faintText
                        font: search.font
                    }
                }
            }

            ListView {
                id: list

                visible: picker.usable && picker.viewedModels.length > 0
                width: parent.width - 16
                height: Math.min(contentHeight, 8 * 36)
                clip: true
                boundsBehavior: Flickable.StopAtBounds
                model: picker.shown

                Controls.ScrollBar.vertical: ScrollThumb {
                    thickness: 4
                }

                delegate: Pressable {
                    id: row

                    required property var modelData
                    readonly property bool chosen: picker.viewing === picker.provider && modelData.id === picker.model

                    width: ListView.view.width
                    pressScale: Theme.rowPressScale
                    height: 36
                    Accessible.role: Accessible.MenuItem
                    Accessible.name: modelData.name
                    Accessible.checked: chosen
                    onClicked: picker.pick(modelData.id)

                    Rectangle {
                        anchors.fill: parent
                        radius: Theme.radiusRow - 2
                        color: row.containsMouse ? Theme.hover : "transparent"
                    }

                    AgentLogo {
                        anchors.left: parent.left
                        anchors.leftMargin: 10
                        anchors.verticalCenter: parent.verticalCenter
                        provider: picker.viewing
                        size: 16
                    }

                    Text {
                        anchors.left: parent.left
                        anchors.leftMargin: 36
                        width: parent.width - 72
                        anchors.verticalCenter: parent.verticalCenter
                        horizontalAlignment: Text.AlignLeft
                        elide: Text.ElideRight
                        text: row.modelData.name
                        color: Theme.text
                        font.pixelSize: Theme.sizeSecond
                    }

                    Icon {
                        visible: row.chosen
                        anchors.right: parent.right
                        anchors.rightMargin: 10
                        anchors.verticalCenter: parent.verticalCenter
                        color: Theme.text
                        path: "M229.66,77.66l-128,128a8,8,0,0,1-11.32,0l-56-56a8,8,0,0,1,11.32-11.32L96,188.69,218.34,66.34a8,8,0,0,1,11.32,11.32Z"
                    }
                }
            }

            Text {
                visible: list.visible && !picker.shown.length
                width: parent.width - 16
                padding: 10
                wrapMode: Text.Wrap
                text: qsTr("Nothing matches \"%1\". Try another word.").arg(picker.query.trim())
                color: Theme.secondText
                font.pixelSize: Theme.sizeSecond
            }

            Column {
                visible: picker.usable && !picker.viewedModels.length
                padding: 10
                spacing: 18

                Repeater {
                    model: [150, 120, 170]

                    delegate: Rectangle {
                        required property int modelData

                        width: modelData
                        height: 10
                        radius: 5
                        color: Theme.line
                    }
                }
            }

            Column {
                visible: !picker.usable
                width: parent.width - 16
                padding: 10
                spacing: 12

                Text {
                    width: parent.width - 20
                    wrapMode: Text.Wrap
                    text: picker.viewedStatus === "missing"
                          ? qsTr("Skyra cannot find %1 on this computer. Install %1, then check again.").arg(picker.library.nameOf(picker.viewing))
                          : picker.viewing === "api" ? qsTr("Add an API key or a local model in settings.")
                          : qsTr("%1 is not signed in").arg(picker.library.nameOf(picker.viewing))
                    color: Theme.text
                    font.pixelSize: Theme.sizeSecond
                    lineHeightMode: Text.FixedHeight
                    lineHeight: 21
                }

                Button {
                    kind: "second"
                    small: true
                    label: picker.viewedStatus === "missing" ? qsTr("Check again") : picker.viewing === "api" ? qsTr("Open settings") : qsTr("Sign in")
                    onClicked: {
                        if (picker.viewedStatus === "missing")
                            Agent.check(picker.viewing)
                        else if (picker.viewing === "api") {
                            picker.close()
                            picker.library.openSettings("agents")
                        } else
                            Agent.signIn(picker.viewing)
                    }
                }
            }

            Text {
                visible: picker.locked
                width: parent.width - 16
                leftPadding: 10
                rightPadding: 10
                topPadding: 4
                bottomPadding: 4
                wrapMode: Text.Wrap
                text: qsTr("Switch agents after this reply.")
                color: Theme.faintText
                font.pixelSize: Theme.sizeSmall
                lineHeightMode: Text.FixedHeight
                lineHeight: 19
            }
        }

        Rectangle {
            visible: picker.reasoning
            width: 1
            height: Math.max(rail.height, middle.height, levels.visible ? levels.height : 0)
            color: Theme.line
        }

        Column {
            id: levels

            visible: picker.reasoning
            width: 176
            padding: 8

            Text {
                leftPadding: 10
                topPadding: 8
                bottomPadding: 8
                text: qsTr("Reasoning")
                color: Theme.faintText
                font.pixelSize: Theme.sizeSmall
            }

            Repeater {
                model: picker.current?.efforts ?? []

                delegate: Pressable {
                    id: level

                    required property string modelData

                    width: levels.width - 16
                    height: 36
                    pressScale: Theme.rowPressScale
                    Accessible.role: Accessible.MenuItem
                    Accessible.name: picker.levelName(modelData)
                    Accessible.checked: modelData === picker.effort
                    onClicked: {
                        picker.chosen({ provider: picker.provider, model: picker.model, effort: level.modelData })
                        picker.close()
                    }

                    Rectangle {
                        anchors.fill: parent
                        radius: Theme.radiusRow - 2
                        color: level.containsMouse ? Theme.hover : "transparent"
                    }

                    Row {
                        anchors.left: parent.left
                        anchors.leftMargin: 10
                        anchors.verticalCenter: parent.verticalCenter
                        spacing: 8

                        Text {
                            text: picker.levelName(level.modelData)
                            color: Theme.text
                            font.pixelSize: Theme.sizeSecond
                        }

                        Text {
                            visible: level.modelData === picker.current?.defaultEffort
                            text: qsTr("Default")
                            color: Theme.faintText
                            font.pixelSize: Theme.sizeSecond
                        }
                    }

                    Icon {
                        visible: level.modelData === picker.effort
                        anchors.right: parent.right
                        anchors.rightMargin: 10
                        anchors.verticalCenter: parent.verticalCenter
                        color: Theme.text
                        path: "M229.66,77.66l-128,128a8,8,0,0,1-11.32,0l-56-56a8,8,0,0,1,11.32-11.32L96,188.69,218.34,66.34a8,8,0,0,1,11.32,11.32Z"
                    }
                }
            }
        }
    }
}
