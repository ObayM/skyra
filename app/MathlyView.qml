pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Controls.Basic as Controls

Flickable {
    id: view

    required property Library library
    readonly property string course: library.mathlyCourse
    property var catalog: null
    property string problem
    property int asked
    readonly property bool signedIn: library.mathlySignedIn
    readonly property bool loading: signedIn && !catalog && !problem
    readonly property var courses: !course && catalog ? catalog.courses ?? [] : []
    readonly property var picked: course && catalog ? catalog.course ?? null : null
    readonly property var units: picked ? catalog.units ?? [] : []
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
            Agent.mathly({ op: "catalog", id: ++asked, course })
    }

    function counted(entry) {
        const units = entry.units === 1 ? qsTr("1 unit") : qsTr("%n units", "", entry.units)
        const lessons = entry.lessons === 1 ? qsTr("1 lesson") : qsTr("%n lessons", "", entry.lessons)
        return qsTr("%1, %2").arg(units).arg(lessons)
    }

    function learnCourse() {
        library.learnMathly({ kind: "course", course: picked.id, title: picked.name, subject: picked.subject })
    }

    function learnUnit(unit) {
        library.learnMathly({ kind: "unit", course: picked.id, unit: unit.name, title: unit.name, courseTitle: picked.name, subject: picked.subject })
    }

    function learnLesson(lesson) {
        library.learnMathly({ kind: "lesson", key: lesson.key, course: picked.id, title: lesson.title || lesson.key, courseTitle: picked.name, subject: picked.subject })
    }

    onCourseChanged: load()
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
            topPadding: view.course ? 12 : 28
            spacing: 6

            Button {
                visible: view.course !== ""
                anchors.left: parent.left
                anchors.leftMargin: -14
                kind: "ghost"
                small: true
                label: qsTr("All courses")
                onClicked: view.library.mathlyCourse = ""
            }

            Item {
                width: parent.width
                height: Math.max(title.height, learnCourse.height)

                Text {
                    id: title

                    anchors.left: parent.left
                    anchors.verticalCenter: parent.verticalCenter
                    width: parent.width - (learnCourse.visible ? learnCourse.width + 16 : 0)
                    horizontalAlignment: Text.AlignLeft
                    wrapMode: Text.Wrap
                    text: view.picked ? Prose.isolated(view.picked.name) : view.course ? "" : "Mathly"
                    color: Theme.text
                    font.pixelSize: Theme.sizeTitle
                    font.weight: Font.DemiBold
                    font.letterSpacing: Theme.trackingTitle
                }

                Button {
                    id: learnCourse

                    visible: !!view.picked
                    anchors.right: parent.right
                    anchors.verticalCenter: parent.verticalCenter
                    label: qsTr("Learn course")
                    onClicked: view.learnCourse()
                }
            }

            Text {
                width: parent.width
                horizontalAlignment: Text.AlignLeft
                wrapMode: Text.Wrap
                text: view.picked?.summary ? Prose.isolated(view.picked.summary) : view.picked || view.course ? "" : qsTr("Pick a course, a unit or a lesson, and your agent teaches it in a new chat, its own way.")
                visible: text !== ""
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
                detail: view.library.mathlySigningIn ? qsTr("Skyra opened your browser. Finish signing in there.") : qsTr("Its courses show here once you sign in.")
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
            visible: !!view.catalog && !view.course && view.courses.length === 0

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
                            onClicked: view.library.mathlyCourse = modelData.id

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

        Repeater {
            model: view.units

            Column {
                id: unitGroup

                required property var modelData

                width: column.width
                spacing: 6

                Item {
                    width: parent.width
                    height: learnUnit.height

                    Text {
                        anchors.left: parent.left
                        anchors.leftMargin: 2
                        anchors.verticalCenter: parent.verticalCenter
                        width: parent.width - learnUnit.width - 16
                        horizontalAlignment: Text.AlignLeft
                        elide: Text.ElideRight
                        text: unitGroup.modelData.name ? Prose.isolated(unitGroup.modelData.name) : qsTr("Other lessons")
                        color: Theme.text
                        font.pixelSize: Theme.sizeSecond
                        font.weight: Font.Medium
                    }

                    Button {
                        id: learnUnit

                        visible: !!unitGroup.modelData.name
                        anchors.right: parent.right
                        anchors.rightMargin: -10
                        kind: "ghost"
                        small: true
                        label: qsTr("Learn unit")
                        onClicked: view.learnUnit(unitGroup.modelData)
                    }
                }

                Card {
                    Repeater {
                        model: unitGroup.modelData.lessons

                        SettingsRow {
                            id: lessonRow

                            required property var modelData
                            required property int index

                            width: parent.width
                            first: index === 0
                            label: Prose.isolated(modelData.title || modelData.key)
                            detail: modelData.summary ? Prose.isolated(modelData.summary) : ""

                            Button {
                                kind: "second"
                                small: true
                                label: qsTr("Learn")
                                onClicked: view.learnLesson(lessonRow.modelData)
                            }
                        }
                    }
                }
            }
        }
    }
}
