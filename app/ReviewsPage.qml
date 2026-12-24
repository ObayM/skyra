pragma ComponentBehavior: Bound

import QtQuick
import "reviews.mjs" as Rules

FocusScope {
    id: page

    required property Library library
    property string tab: "decks"
    property var removed: null
    readonly property real gutter: Math.max(Theme.sideGutter, (width - 960) / 2)

    function browse(deck) {
        tab = "cards"
        cards.item.showDeck(deck)
    }

    function edit(id) {
        tab = "cards"
        cards.item.edit(id)
    }

    function remove(id) {
        removed = Reviews.remove(id)
        forget.restart()
    }

    function restore() {
        Reviews.restore(removed)
        removed = null
    }

    function goBack() {
        return cards.item?.goBack() ?? false
    }

    Timer {
        id: forget

        interval: 10000
        onTriggered: page.removed = null
    }

    Item {
        id: head

        x: page.gutter
        width: parent.width - 2 * page.gutter
        height: 56

        Text {
            anchors.left: parent.left
            anchors.verticalCenter: parent.verticalCenter
            text: qsTr("Reviews")
            color: Theme.text
            font.pixelSize: Theme.sizeTitle
            font.weight: Font.DemiBold
            font.letterSpacing: Theme.trackingTitle
        }

        Row {
            anchors.right: parent.right
            anchors.verticalCenter: parent.verticalCenter
            spacing: 10

            Button {
                kind: "second"
                small: true
                label: qsTr("Add card")
                onClicked: {
                    page.tab = "cards"
                    cards.item.add()
                }
            }

            Button {
                visible: Reviews.dueCount > 0
                small: true
                label: qsTr("Review %n cards", "", Reviews.dueCount)
                onClicked: page.library.openReviews("all")
            }
        }
    }

    Row {
        id: tabs

        anchors.top: head.bottom
        anchors.topMargin: 8
        anchors.left: parent.left
        anchors.leftMargin: page.gutter
        spacing: 24

        Repeater {
            model: [["decks", qsTr("Decks")], ["cards", qsTr("Cards")], ["stats", qsTr("Stats")]]

            Pressable {
                id: choice

                required property var modelData
                readonly property bool chosen: page.tab === modelData[0]

                width: word.implicitWidth
                height: 38
                activeFocusOnTab: true
                Accessible.role: Accessible.PageTab
                Accessible.name: modelData[1]
                Accessible.selected: chosen
                onClicked: page.tab = modelData[0]
                Keys.onSpacePressed: page.tab = modelData[0]

                Text {
                    id: word

                    anchors.verticalCenter: parent.verticalCenter
                    text: choice.modelData[1]
                    color: choice.chosen || choice.containsMouse || choice.activeFocus ? Theme.text : Theme.secondText
                    font.pixelSize: Theme.sizeNote
                    font.weight: Font.Medium
                }

                Rectangle {
                    visible: choice.chosen
                    anchors.bottom: parent.bottom
                    width: parent.width
                    height: 2
                    color: Theme.text
                }
            }
        }
    }

    Rectangle {
        id: rule

        anchors.top: tabs.bottom
        x: page.gutter
        width: parent.width - 2 * page.gutter
        height: 1
        color: Theme.line
    }

    Item {
        id: room

        anchors.top: rule.bottom
        anchors.bottom: parent.bottom
        width: parent.width

        Loader {
            active: page.tab === "decks"
            anchors.fill: parent

            sourceComponent: DecksTab {
                library: page.library
                gutter: page.gutter
                onBrowsed: deck => page.browse(deck)
            }
        }

        Loader {
            id: cards

            active: page.tab === "cards"
            anchors.fill: parent

            sourceComponent: CardsTab {
                library: page.library
                gutter: page.gutter
                onRemoved: id => page.remove(id)
            }
        }

        Loader {
            active: page.tab === "stats"
            anchors.fill: parent

            sourceComponent: StatsTab {
                library: page.library
                gutter: page.gutter
                onEdited: id => page.edit(id)
            }
        }
    }

    Rectangle {
        visible: page.removed !== null
        anchors.bottom: parent.bottom
        anchors.bottomMargin: 20
        anchors.horizontalCenter: parent.horizontalCenter
        width: notice.width + 28
        height: 48
        radius: Theme.radiusCard
        color: Theme.raised
        border.color: Theme.surfaceInputLine

        Row {
            id: notice

            anchors.centerIn: parent
            spacing: 12

            Text {
                anchors.verticalCenter: parent.verticalCenter
                leftPadding: 4
                text: qsTr("Card deleted")
                color: Theme.text
                font.pixelSize: Theme.sizeSecond
            }

            Button {
                small: true
                kind: "second"
                label: qsTr("Undo")
                onClicked: page.restore()
            }
        }
    }
}
