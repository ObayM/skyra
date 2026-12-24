pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Controls.Basic as Controls

Flickable {
    id: view

    required property Library library
    property var catalog: null
    property string problem
    property int asked
    readonly property bool signedIn: library.mathlySignedIn
    readonly property bool loading: signedIn && !catalog && !problem
    readonly property var courses: catalog ? catalog.courses ?? [] : []
    readonly property var subjectNames: ({ math: qsTr("Maths"), physics: qsTr("Physics"), chemistry: qsTr("Chemistry") })
    readonly property var subjects: [...new Set(courses.map(entry => entry.subject))]

    component Card: Rectangle {
        default property alias rows: list.data

        width: column.width
        height: list.height
        radius: Theme.radiusCard
        color: Theme.surface
        border.color: Theme.surfaceLine

        Column {
            id: list

            width: parent.width
        }
    }

    component GroupLabel: Text {
        width: parent.width
        leftPadding: 2
        horizontalAlignment: Text.AlignLeft
        color: Theme.secondText
        font.pixelSize: Theme.sizeSmall
    }

    function load() {
        catalog = null
        problem = ""
        contentY = 0
        if (signedIn)
            Agent.mathly({ op: "catalog", id: ++asked })
    }

    function counted(entry) {
        const units = entry.units === 1 ? qsTr("1 unit") : qsTr("%n units", "", entry.units)
        const lessons = entry.lessons === 1 ? qsTr("1 lesson") : qsTr("%n lessons", "", entry.lessons)
        return qsTr("%1, %2").arg(units).arg(lessons)
    }

    onSignedInChanged: load()
    Component.onCompleted: load()

    Connections {
        target: Agent

        function onMathlyAnswered(answer) {
            if (answer.id !== view.asked)
                return
            if (answer.catalog)
                view.catalog = answer.catalog
            else
                view.problem = answer.problem || "unknown"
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

        Column {
            width: parent.width
            topPadding: 28
            spacing: 6

            Text {
                width: parent.width
                horizontalAlignment: Text.AlignLeft
                text: "Mathly"
                color: Theme.text
                font.pixelSize: Theme.sizeTitle
                font.weight: Font.DemiBold
                font.letterSpacing: Theme.trackingTitle
            }

            Text {
                width: parent.width
                horizontalAlignment: Text.AlignLeft
                wrapMode: Text.Wrap
                text: qsTr("Pick a course to add it as a subject. Its lessons show on the subject's page.")
                color: Theme.secondText
                font.pixelSize: Theme.sizeBody
                lineHeightMode: Text.FixedHeight
                lineHeight: Theme.bodyLineHeight
            }
        }

        Card {
            visible: !view.signedIn

            SettingsRow {
                width: parent.width
                first: true
                label: qsTr("Sign in to Mathly")
                detail: view.library.mathlySigningIn ? qsTr("Skyra opened your browser. Finish signing in there.") : view.library.mathlyWaiting ? qsTr("Your lesson starts once you sign in.") : qsTr("Its courses show here once you sign in.")
                problem: view.library.mathlyProblemText

                Button {
                    small: true
                    kind: view.library.mathlySigningIn ? "second" : "primary"
                    label: view.library.mathlySigningIn ? qsTr("Cancel") : qsTr("Sign in")
                    onClicked: view.library.mathlySigningIn ? view.library.mathlySignOut() : view.library.mathlySignIn()
                }
            }
        }

        Card {
            visible: view.loading

            Repeater {
                model: 3

                Item {
                    required property int index

                    width: parent.width
                    height: 80

                    Rectangle {
                        visible: parent.index > 0
                        width: parent.width
                        height: 1
                        color: Theme.line
                    }

                    Column {
                        anchors.left: parent.left
                        anchors.leftMargin: 18
                        anchors.verticalCenter: parent.verticalCenter
                        spacing: 12

                        Rectangle {
                            width: 220
                            height: 12
                            radius: 6
                            color: Theme.line
                        }

                        Rectangle {
                            width: 140
                            height: 10
                            radius: 5
                            color: Theme.line
                        }
                    }
                }
            }
        }

        Card {
            visible: view.signedIn && view.problem !== ""

            SettingsRow {
                width: parent.width
                first: true
                label: view.problem === "offline" ? qsTr("Skyra cannot reach Mathly") : qsTr("Mathly did not answer")
                detail: view.problem === "offline" ? qsTr("Check your connection and try again.") : qsTr("Try again in a moment.")

                Button {
                    kind: "second"
                    small: true
                    label: qsTr("Try again")
                    onClicked: view.load()
                }
            }
        }

        Card {
            visible: !!view.catalog && view.courses.length === 0

            SettingsRow {
                width: parent.width
                first: true
                label: qsTr("No courses yet")
                detail: qsTr("Mathly's courses show here once it has some.")
            }
        }

        Repeater {
            model: view.subjects

            Column {
                id: subjectGroup

                required property string modelData
                readonly property var entries: view.courses.filter(entry => entry.subject === modelData)

                width: column.width
                spacing: 10

                GroupLabel {
                    text: view.subjectNames[subjectGroup.modelData] ?? subjectGroup.modelData
                }

                Card {
                    Repeater {
                        model: subjectGroup.entries

                        Pressable {
                            id: courseRow

                            required property var modelData
                            required property int index

                            width: column.width
                            height: courseLine.implicitHeight
                            pressScale: Theme.rowPressScale
                            Accessible.role: Accessible.Button
                            Accessible.name: modelData.name
                            onClicked: view.library.addCourse(modelData)

                            Rectangle {
                                anchors.fill: parent
                                anchors.margins: 4
                                anchors.topMargin: courseRow.index > 0 ? 5 : 4
                                radius: Theme.radiusRow
                                color: courseRow.containsMouse ? Theme.hover : "transparent"
                            }

                            SettingsRow {
                                id: courseLine

                                width: parent.width
                                first: courseRow.index === 0
                                label: Prose.isolated(courseRow.modelData.name)
                                detail: view.counted(courseRow.modelData)

                                Icon {
                                    size: 16
                                    color: courseRow.containsMouse ? Theme.text : Theme.secondText
                                    path: "M181.66,133.66l-80,80a8,8,0,0,1-11.32-11.32L164.69,128,90.34,53.66a8,8,0,0,1,11.32-11.32l80,80A8,8,0,0,1,181.66,133.66Z"
                                    directional: true
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
