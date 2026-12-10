pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Controls.Basic as Controls

Flickable {
    id: home

    required property Library library
    readonly property var latest: library.latest
    readonly property bool hasFolder: Books.folder !== ""

    function bookDetail(book) {
        const count = library.bookChats[book.path] ?? 0
        if (!count)
            return `${book.pages} pages, not started`
        return `${book.pages} pages, ${count} ${count === 1 ? "chapter" : "chapters"} started`
    }

    contentHeight: column.height + 36
    clip: true
    boundsBehavior: Flickable.StopAtBounds
    acceptedButtons: Qt.NoButton

    Controls.ScrollBar.vertical: ScrollThumb {}

    Column {
        id: column

        visible: home.latest !== null || home.hasFolder
        x: (home.width - width) / 2
        y: 8
        width: Math.min(Theme.columnWidth, home.width - 2 * Theme.sideGutter)
        spacing: Theme.messageGap

        Text {
            topPadding: 28
            text: "Pick up where you stopped"
            color: Theme.text
            font.pixelSize: Theme.sizeTitle
            font.weight: Font.DemiBold
            font.letterSpacing: Theme.trackingTitle
        }

        ContinueCard {
            visible: home.latest !== null || !Books.missing
            width: parent.width
            heading: home.latest ? Prose.isolated(home.latest.title || home.latest.bookTitle) : ""
            detail: home.latest ? home.library.whereText(home.latest) : "Open any book below to start your first chapter."
            canContinue: home.latest !== null
            sky: home.library.constellation
            onContinued: home.library.openChat(home.latest.chatId)
        }

        Column {
            id: shelf

            visible: home.hasFolder
            width: parent.width

            Text {
                leftPadding: 14
                topPadding: 10
                bottomPadding: 4
                text: "In this folder"
                color: Theme.faintText
                font.pixelSize: Theme.sizeSecond
            }

            Repeater {
                model: Books.books

                delegate: BookRow {
                    required property var modelData

                    width: shelf.width
                    heading: modelData.title
                    detail: home.bookDetail(modelData)
                    stars: Sky.count(star => star.sky === modelData.path)
                    onClicked: home.library.openBook(modelData)
                }
            }

            Text {
                visible: Books.scanned && !Books.missing && Books.books.length === 0
                width: parent.width
                padding: 14
                wrapMode: Text.Wrap
                text: `No PDF books in ${Books.label(Books.folder)} yet. Add some, or choose another folder.`
                color: Theme.secondText
                font.pixelSize: Theme.sizeBody
            }

            ErrorNote {
                visible: Books.missing
                width: parent.width
                kind: "folder_gone"
                folder: Books.label(Books.folder)
                onRetry: home.library.chooseFolder()
            }
        }
    }

    Column {
        visible: !column.visible
        x: (home.width - width) / 2
        y: (home.height - height) / 2
        width: Math.min(Theme.columnWidth, home.width - 2 * Theme.sideGutter)
        spacing: Theme.messageGap

        Text {
            width: parent.width
            horizontalAlignment: Text.AlignHCenter
            wrapMode: Text.Wrap
            text: "Ask about anything, or add a folder of books whenever you want."
            color: Theme.secondText
            font.pixelSize: Theme.sizeBody
        }

        Button {
            anchors.horizontalCenter: parent.horizontalCenter
            kind: "second"
            label: "Choose folder"
            onClicked: home.library.chooseFolder()
        }
    }
}
