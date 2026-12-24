pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Controls.Basic as Controls
import "reviews.mjs" as Rules

Flickable {
    id: view

    required property Library library
    property real gutter
    readonly property int enough: 20
    readonly property var days: Rules.forecast(Reviews.cards, Reviews.today, 30)
    readonly property int most: Math.max(1, ...days)
    readonly property var whole: Rules.recall(Reviews.answers, Reviews.today, 30)
    readonly property var decks: library.subjects.map(subject => ({ id: subject.id, name: subject.name })).concat([{ id: "free", name: qsTr("Free study") }]).map(deck => {
        const ids = new Set(Reviews.inside(deck.id).map(card => card.id))
        return Object.assign(deck, Rules.recall(Reviews.answers.filter(answer => ids.has(answer.card)), Reviews.today, 30))
    }).filter(deck => deck.count >= enough)
    readonly property var missed: Rules.mostMissed(Reviews.cards, 8)

    signal edited(string id)

    function dateOf(index) {
        return new Date(Rules.after(Reviews.today, index) + "T12:00").toLocaleDateString(Qt.locale(Language.current), "d MMMM").replace(/[٠-٩]/g, digit => digit.charCodeAt(0) - 0x660)
    }

    contentHeight: column.height + 80
    clip: true
    boundsBehavior: Flickable.StopAtBounds
    acceptedButtons: Qt.NoButton

    Controls.ScrollBar.vertical: ScrollThumb {}

    component Heading: Text {
        width: parent.width
        horizontalAlignment: Text.AlignLeft
        color: Theme.text
        font.pixelSize: Theme.sizeHeading
        font.weight: Font.DemiBold
    }

    component Note: Text {
        width: parent.width
        horizontalAlignment: Text.AlignLeft
        wrapMode: Text.Wrap
        color: Theme.secondText
        font.pixelSize: Theme.sizeNote
        font.features: Theme.numbers
    }

    Column {
        id: column

        x: view.gutter
        width: view.width - 2 * view.gutter
        topPadding: 28
        spacing: 12

        Note {
            visible: !Reviews.cards.length
            text: qsTr("Once you have review cards, this page shows what is coming and what you remember.")
            font.pixelSize: Theme.sizeBody
        }

        Heading {
            visible: chart.visible
            text: qsTr("Next 30 days")
        }

        Note {
            visible: chart.visible
            text: {
                const at = chart.hovered
                return at < 0 ? qsTr("%n cards come back in the next 30 days.", "", view.days.reduce((sum, count) => sum + count, 0))
                              : qsTr("%1: %2").arg(view.dateOf(at)).arg(qsTr("%n cards", "", view.days[at]))
            }
        }

        Item {
            id: chart

            property int hovered: -1
            readonly property real slot: width / view.days.length

            visible: Reviews.cards.length > 0
            width: parent.width
            height: 172

            Text {
                anchors.left: parent.left
                anchors.top: parent.top
                text: view.most
                color: Theme.faintText
                font.pixelSize: Theme.sizeHint
                font.features: Theme.numbers
            }

            Rectangle {
                y: 18
                width: parent.width
                height: 1
                color: Theme.line
            }

            Row {
                id: bars

                y: 18
                width: parent.width
                height: 128

                Repeater {
                    model: view.days.length

                    Item {
                        id: day

                        required property int index
                        readonly property int count: view.days[index]

                        width: chart.slot
                        height: bars.height

                        Rectangle {
                            anchors.horizontalCenter: parent.horizontalCenter
                            anchors.bottom: parent.bottom
                            width: Math.min(24, parent.width - 4)
                            height: day.count ? Math.max(3, parent.height * day.count / view.most) : 0
                            topLeftRadius: Math.min(4, height)
                            topRightRadius: Math.min(4, height)
                            color: chart.hovered === day.index ? Theme.blueLight : Theme.blue
                        }

                        HoverHandler {
                            onHoveredChanged: {
                                if (hovered)
                                    chart.hovered = day.index
                                else if (chart.hovered === day.index)
                                    chart.hovered = -1
                            }
                        }
                    }
                }
            }

            Rectangle {
                y: bars.y + bars.height
                width: parent.width
                height: 1
                color: Theme.inputLine
            }

            Repeater {
                model: [0, 7, 14, 21, 28]

                Text {
                    required property int modelData

                    anchors.left: parent.left
                    anchors.leftMargin: Math.max(0, Math.min(chart.width - width, (modelData + 0.5) * chart.slot - (modelData ? width / 2 : chart.slot / 2)))
                    y: bars.y + bars.height + 7
                    text: modelData ? view.dateOf(modelData) : qsTr("Today")
                    color: Theme.faintText
                    font.pixelSize: Theme.sizeHint
                }
            }
        }

        Item {
            width: 1
            height: 16
        }

        Heading {
            visible: Reviews.cards.length > 0
            text: qsTr("How much you remember")
        }

        Note {
            visible: Reviews.cards.length > 0
            text: view.whole.count >= view.enough ? qsTr("In the last 30 days you still knew %1% of your cards when they came back.").arg(Math.round(view.whole.share * 100))
                                                  : qsTr("This shows after %1 reviews. You have done %2 so far.").arg(view.enough).arg(view.whole.count)
        }

        Repeater {
            model: view.decks.length > 1 ? view.decks : []

            Item {
                id: deck

                required property var modelData

                width: column.width
                height: 30

                Text {
                    anchors.left: parent.left
                    anchors.verticalCenter: parent.verticalCenter
                    width: Math.min(220, parent.width * 0.35)
                    horizontalAlignment: Text.AlignLeft
                    elide: Text.ElideRight
                    textFormat: Text.PlainText
                    text: deck.modelData.name
                    color: Theme.text
                    font.pixelSize: Theme.sizeSecond
                }

                Rectangle {
                    id: track

                    anchors.left: parent.left
                    anchors.leftMargin: Math.min(220, parent.width * 0.35) + 16
                    anchors.right: share.left
                    anchors.verticalCenter: parent.verticalCenter
                    height: 8
                    radius: 4
                    color: Theme.selected

                    Rectangle {
                        anchors.left: parent.left
                        width: parent.width * deck.modelData.share
                        height: parent.height
                        radius: 4
                        color: Theme.blue
                    }
                }

                Text {
                    id: share

                    anchors.right: parent.right
                    anchors.verticalCenter: parent.verticalCenter
                    width: 56
                    horizontalAlignment: Text.AlignRight
                    text: qsTr("%1%").arg(Math.round(deck.modelData.share * 100))
                    color: Theme.secondText
                    font.pixelSize: Theme.sizeSecond
                    font.features: Theme.numbers
                }
            }
        }

        Item {
            width: 1
            height: 16
        }

        Heading {
            visible: view.missed.length > 0
            text: qsTr("Cards you miss most")
        }

        Column {
            width: parent.width

            Repeater {
                model: view.missed

                Pressable {
                    id: card

                    required property var modelData

                    width: column.width
                    height: 48
                    pressScale: 1
                    Accessible.role: Accessible.Button
                    Accessible.name: modelData.front
                    onClicked: view.edited(modelData.id)

                    Rectangle {
                        anchors.fill: parent
                        anchors.leftMargin: -12
                        anchors.rightMargin: -12
                        radius: Theme.radiusRow
                        color: card.containsMouse ? Theme.hover : "transparent"
                    }

                    ProseText {
                        anchors.left: parent.left
                        anchors.verticalCenter: parent.verticalCenter
                        width: Math.min(implicitWidth, parent.width - times.width - 16)
                        maximumLines: 1
                        markdown: card.modelData.front
                        notation: view.library.cardNotation(card.modelData)
                        color: Theme.text
                        font.pixelSize: Theme.sizeNote
                        lineHeight: Theme.sizeNote * 1.5
                    }

                    Text {
                        id: times

                        anchors.right: parent.right
                        anchors.verticalCenter: parent.verticalCenter
                        text: qsTr("missed %n times", "", card.modelData.lapses)
                        color: Theme.secondText
                        font.pixelSize: Theme.sizeSmall
                        font.features: Theme.numbers
                    }
                }
            }
        }
    }
}
