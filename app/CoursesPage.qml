pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Controls.Basic as Controls

Flickable {
    id: page

    required property Library library
    required property string chosen
    readonly property var courses: library.courses
    readonly property var languages: [{ id: "ar", name: "العربية" }, { id: "en", name: "English" }].filter(({ id }) => courses.some(course => course.lang === id))
    readonly property string language: languages.some(({ id }) => id === wanted) ? wanted : languages[0]?.id ?? ""
    readonly property string wanted: chosen || (library.teaching === "follow" ? library.lastLanguage(library.lastSubject) || (Language.rightToLeft ? "ar" : "en") : library.teaching)
    readonly property var subjects: [{ id: "physics", name: qsTr("Physics") }, { id: "chemistry", name: qsTr("Chemistry") }, { id: "math", name: qsTr("Maths") }]
    readonly property int most: Math.max(1, ...courses.map(course => course.lessons.length))

    signal languagePicked(string language)

    Component.onCompleted: Agent.listCourses()

    contentHeight: column.y + column.height + 96
    clip: true
    boundsBehavior: Flickable.StopAtBounds
    acceptedButtons: Qt.NoButton

    Controls.ScrollBar.vertical: ScrollThumb {}

    component CourseRow: Pressable {
        id: row

        required property var modelData
        required property int index
        readonly property var steps: page.library.courseSteps(modelData)
        readonly property int done: steps.filter(step => step.done).length
        readonly property bool begun: steps.some(step => step.done || step.begun)

        x: -14
        width: parent.width + 28
        height: Math.max(96, naming.height + 28)
        pressScale: Theme.rowPressScale
        Accessible.role: Accessible.Button
        Accessible.name: modelData.name
        onClicked: page.library.openCourse(modelData.id)

        Rectangle {
            visible: row.index > 0
            x: 14
            width: parent.width - 28
            height: 1
            color: Theme.line
        }

        Rectangle {
            anchors.fill: parent
            radius: Theme.radiusRow
            color: row.containsMouse ? Theme.raised : "transparent"

            Behavior on color {
                ColorAnimation {
                    duration: Theme.hoverDuration
                }
            }
        }

        Column {
            id: naming

            anchors.left: parent.left
            anchors.leftMargin: 14
            anchors.verticalCenter: parent.verticalCenter
            width: Math.min(300, Math.max(200, row.width * 0.34))
            spacing: 4

            Text {
                width: parent.width
                text: Prose.isolated(row.modelData.name)
                textFormat: Text.PlainText
                horizontalAlignment: Text.AlignLeft
                wrapMode: Text.Wrap
                color: Theme.text
                font.pixelSize: Theme.sizeHeading
                font.weight: Font.DemiBold
            }

            Text {
                width: parent.width
                text: page.library.courseSize(row.steps)
                horizontalAlignment: Text.AlignLeft
                color: Theme.secondText
                font.pixelSize: Theme.sizeSecond
                font.features: Theme.numbers
            }
        }

        Item {
            id: sky

            anchors.left: naming.right
            anchors.leftMargin: 28
            anchors.right: go.left
            anchors.rightMargin: 28
            anchors.verticalCenter: parent.verticalCenter
            height: 72

            Trail {
                anchors.left: parent.left
                width: Math.max(60, sky.width * row.steps.length / page.most)
                height: parent.height
                course: row.modelData.id
                lessons: row.steps
                bright: row.containsMouse
            }
        }

        Item {
            id: go

            anchors.right: parent.right
            anchors.rightMargin: 14
            anchors.verticalCenter: parent.verticalCenter
            width: Math.max(16, more.width)
            height: more.height

            Text {
                id: more

                visible: row.begun
                anchors.right: parent.right
                text: qsTr("Continue")
                color: row.containsMouse ? Theme.text : Theme.secondText
                font.pixelSize: Theme.sizeSecond
            }

            Icon {
                visible: !row.begun
                anchors.right: parent.right
                anchors.verticalCenter: parent.verticalCenter
                size: 16
                color: row.containsMouse ? Theme.text : Theme.secondText
                path: "M181.66,133.66l-80,80a8,8,0,0,1-11.32-11.32L164.69,128,90.34,53.66a8,8,0,0,1,11.32-11.32l80,80A8,8,0,0,1,181.66,133.66Z"
                directional: true
            }
        }
    }

    Column {
        id: column

        x: (page.width - width) / 2
        y: 24
        width: Math.min(900, page.width - 2 * Theme.sideGutter - 28)
        spacing: 36

        Item {
            width: parent.width
            height: heading.height

            Column {
                id: heading

                anchors.left: parent.left
                anchors.right: chips.left
                anchors.rightMargin: 32
                spacing: 8

                Text {
                    width: parent.width
                    horizontalAlignment: Text.AlignLeft
                    text: qsTr("Courses")
                    color: Theme.text
                    font.pixelSize: 36
                    font.weight: Font.DemiBold
                    font.letterSpacing: -36 * 0.035
                }

                Text {
                    width: parent.width
                    horizontalAlignment: Text.AlignLeft
                    wrapMode: Text.Wrap
                    text: qsTr("Pick one and your agent teaches it, lesson by lesson. Each star is a lesson.")
                    color: Theme.secondText
                    font.pixelSize: Theme.sizeBody
                    lineHeightMode: Text.FixedHeight
                    lineHeight: Theme.bodyLineHeight
                }
            }

            Row {
                id: chips

                visible: page.languages.length > 1
                anchors.right: parent.right
                anchors.bottom: parent.bottom
                spacing: Theme.chipGap

                Repeater {
                    model: page.languages

                    Button {
                        required property var modelData

                        kind: page.language === modelData.id ? "light" : "second"
                        small: true
                        label: modelData.name
                        onClicked: page.languagePicked(modelData.id)
                    }
                }
            }
        }

        Rectangle {
            visible: !page.courses.length && page.library.coursesProblem !== ""
            width: parent.width
            height: trouble.height
            radius: Theme.radiusCard
            color: Theme.surface
            border.color: Theme.surfaceLine

            SettingsRow {
                id: trouble

                width: parent.width
                first: true
                label: page.library.coursesProblem === "offline" ? qsTr("Skyra cannot reach the courses") : qsTr("The courses did not load")
                detail: page.library.coursesProblem === "offline" ? qsTr("Check your connection and try again.") : qsTr("Try again in a moment.")

                Button {
                    kind: "second"
                    small: true
                    label: qsTr("Try again")
                    onClicked: {
                        page.library.coursesProblem = ""
                        Agent.listCourses()
                    }
                }
            }
        }

        Column {
            visible: !page.courses.length && !page.library.coursesProblem
            width: parent.width

            Repeater {
                model: 3

                Item {
                    width: parent.width
                    height: 96

                    Column {
                        anchors.left: parent.left
                        anchors.verticalCenter: parent.verticalCenter
                        spacing: 12

                        Rectangle {
                            width: 220
                            height: 13
                            radius: 6
                            color: Theme.line
                        }

                        Rectangle {
                            width: 130
                            height: 10
                            radius: 5
                            color: Theme.line
                        }
                    }
                }
            }
        }

        Repeater {
            model: page.subjects

            Column {
                id: shelf

                required property var modelData
                readonly property var entries: page.courses.filter(course => course.subject === modelData.id && course.lang === page.language)

                visible: entries.length > 0
                width: column.width
                spacing: 4

                Text {
                    width: parent.width
                    horizontalAlignment: Text.AlignLeft
                    text: shelf.modelData.name
                    color: Theme.secondText
                    font.pixelSize: Theme.sizeSecond
                    font.weight: Font.Medium
                }

                Repeater {
                    model: shelf.entries

                    CourseRow {}
                }
            }
        }
    }
}
