pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Controls.Basic as Controls
import "reviews.mjs" as Rules

Flickable {
    id: view

    required property Library library
    property real gutter
    readonly property var decks: {
        const known = library.subjects.map(subject => ({ id: subject.id, name: subject.name })).concat([{ id: "free", name: qsTr("Free study") }])
        return known.map(deck => {
            const cards = Reviews.inside(deck.id)
            const [, tomorrow] = Rules.forecast(cards, Reviews.today, 2)
            return Object.assign(deck, { due: Reviews.due(deck.id).length, tomorrow, total: cards.length })
        }).filter(deck => deck.total)
    }
    readonly property real numberWidth: Math.min(110, width * 0.14)

    signal browsed(string deck)

    contentHeight: table.height + 80
    clip: true
    boundsBehavior: Flickable.StopAtBounds
    acceptedButtons: Qt.NoButton

    Controls.ScrollBar.vertical: ScrollThumb {}

    component Cell: Text {
        height: parent.height
        verticalAlignment: Text.AlignVCenter
        horizontalAlignment: Text.AlignRight
        color: Theme.secondText
        font.pixelSize: Theme.sizeNote
        font.features: Theme.numbers
    }

    component Heading: Cell {
        color: Theme.faintText
        font.pixelSize: Theme.sizeSmall
    }

    Column {
        id: table

        x: view.gutter
        width: view.width - 2 * view.gutter

        Item {
            visible: view.decks.length > 0
            width: parent.width
            height: 44

            Heading {
                anchors.left: parent.left
                anchors.leftMargin: 12
                horizontalAlignment: Text.AlignLeft
                text: qsTr("Subject")
            }

            Row {
                anchors.right: parent.right
                anchors.rightMargin: 12
                height: parent.height

                Heading {
                    width: view.numberWidth
                    text: qsTr("Due")
                }

                Heading {
                    width: view.numberWidth
                    text: qsTr("Tomorrow")
                }

                Heading {
                    width: view.numberWidth
                    text: qsTr("Cards")
                }
            }
        }

        Repeater {
            model: view.decks

            Pressable {
                id: row

                required property var modelData

                width: table.width
                height: 56
                pressScale: Theme.rowPressScale
                activeFocusOnTab: true
                Accessible.role: Accessible.Button
                Accessible.name: modelData.name
                Accessible.description: qsTr("%n reviews due", "", modelData.due)
                onClicked: modelData.due ? view.library.openReviews(modelData.id) : view.browsed(modelData.id)
                Keys.onSpacePressed: clicked(null)
                Keys.onReturnPressed: clicked(null)

                Rectangle {
                    anchors.fill: parent
                    radius: Theme.radiusRow
                    color: row.containsMouse || browse.containsMouse || row.activeFocus ? Theme.hover : "transparent"
                }

                Text {
                    id: name

                    anchors.left: parent.left
                    anchors.leftMargin: 12
                    anchors.verticalCenter: parent.verticalCenter
                    width: Math.min(implicitWidth, numbers.x > x ? parent.width - numbers.width - 24 - (browse.visible ? browse.width + 12 : 0) : implicitWidth)
                    horizontalAlignment: Text.AlignLeft
                    elide: Text.ElideRight
                    textFormat: Text.PlainText
                    text: row.modelData.name
                    color: Theme.text
                    font.pixelSize: Theme.sizeBody
                    font.weight: Font.Medium
                    font.letterSpacing: Theme.tracking
                }

                Button {
                    id: browse

                    visible: row.modelData.due > 0 && (row.containsMouse || containsMouse)
                    anchors.left: name.right
                    anchors.leftMargin: 12
                    anchors.verticalCenter: parent.verticalCenter
                    small: true
                    kind: "ghost"
                    label: qsTr("Browse cards")
                    onClicked: view.browsed(row.modelData.id)
                }

                Row {
                    id: numbers

                    anchors.right: parent.right
                    anchors.rightMargin: 12
                    height: parent.height

                    Cell {
                        width: view.numberWidth
                        text: row.modelData.due
                        color: row.modelData.due ? Theme.blueLight : Theme.faintText
                        font.weight: row.modelData.due ? Font.DemiBold : Font.Normal
                    }

                    Cell {
                        width: view.numberWidth
                        text: row.modelData.tomorrow
                        color: row.modelData.tomorrow ? Theme.secondText : Theme.faintText
                    }

                    Cell {
                        width: view.numberWidth
                        text: row.modelData.total
                    }
                }
            }
        }

        Text {
            visible: !view.decks.length
            width: Math.min(parent.width, 520)
            topPadding: 32
            horizontalAlignment: Text.AlignLeft
            wrapMode: Text.Wrap
            text: qsTr("Your review cards will be here, one deck for each subject. The agent suggests a few after a lesson, or you can add your own.")
            color: Theme.secondText
            font.pixelSize: Theme.sizeBody
            lineHeight: 1.3
        }
    }
}
