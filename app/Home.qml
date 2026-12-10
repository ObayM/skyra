pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Controls.Basic as Controls

Flickable {
    id: home

    required property Library library
    property bool arabic
    property real covered
    readonly property var latest: library.latest
    readonly property bool hasFolder: Books.folder !== ""
    readonly property bool folderBroken: Books.missing || Books.unreadable
    readonly property var failedBook: Books.books.find(book => book.path === library.failedBook) ?? null
    readonly property var firstBook: Books.scanned && !folderBroken ? Books.books[0] ?? null : null
    readonly property var starters: arabic ? ["لماذا لا يمكن القسمة على صفر؟", "لماذا يطفو رواد الفضاء في المدار؟", "لماذا يزيل الصابون الدهون؟", "لماذا تعكس المرآة اليمين واليسار؟"]
                                           : ["Why can you never divide by zero?", "Why do astronauts float in orbit?", "Why does soap clean grease?", "Why do mirrors flip left and right?"]

    function bookDetail(book) {
        const count = library.bookChats[book.path] ?? 0
        if (!count)
            return `${book.pages} pages, not started`
        return `${book.pages} pages, ${count} ${count === 1 ? "chapter" : "chapters"} started`
    }

    contentHeight: column.height + 40 + covered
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
            visible: home.latest !== null || !home.folderBroken && (!Books.scanned || Books.books.length > 0)
            width: parent.width
            heading: home.latest ? Prose.isolated(home.latest.title || home.latest.bookTitle) : ""
            detail: home.latest ? home.library.whereText(home.latest) : home.firstBook ? `Nothing started yet. Start with ${Prose.isolated(home.firstBook.title)}, page 1.` : ""
            loading: !home.latest && !home.firstBook
            canContinue: home.latest !== null || home.firstBook !== null
            action: home.latest ? "Continue" : "Open book"
            sky: home.library.constellation
            onContinued: home.latest ? home.library.openChat(home.latest.chatId) : home.library.startBook(home.firstBook)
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
                font.pixelSize: Theme.sizeSmall
            }

            Repeater {
                model: home.hasFolder && !Books.scanned ? 3 : 0

                delegate: Item {
                    width: shelf.width
                    height: 72

                    Rectangle {
                        x: 14
                        y: 27
                        width: 18
                        height: 18
                        radius: 4
                        color: Theme.line
                    }

                    Rectangle {
                        x: 46
                        y: 17
                        width: 220
                        height: 12
                        radius: 6
                        color: Theme.line
                    }

                    Rectangle {
                        x: 46
                        y: 43
                        width: 150
                        height: 10
                        radius: 5
                        color: Theme.line
                    }
                }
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

            Column {
                visible: Books.scanned && !home.folderBroken && Books.books.length === 0
                width: parent.width
                padding: 14
                spacing: 14

                Text {
                    width: parent.width - 28
                    wrapMode: Text.Wrap
                    text: `No PDF books in ${Books.label(Books.folder)} yet. Add some, or choose another folder.`
                    color: Theme.secondText
                    font.pixelSize: Theme.sizeBody
                }

                Button {
                    kind: "second"
                    label: "Choose folder"
                    onClicked: home.library.chooseFolder()
                }
            }

            ErrorNote {
                visible: home.folderBroken
                width: parent.width
                kind: Books.missing ? "folder_gone" : "folder_unreadable"
                folder: Books.label(Books.folder)
                onRetry: home.library.chooseFolder()
            }

            Item {
                visible: home.failedBook !== null
                width: parent.width
                height: bookNote.height + 8

                ErrorNote {
                    id: bookNote

                    y: 8
                    width: parent.width
                    kind: "book_failed"
                    book: home.failedBook?.title ?? ""
                    onRetry: home.library.openBook(home.failedBook)
                }
            }
        }
    }

    Column {
        visible: !column.visible
        x: (home.width - width) / 2
        y: home.height - home.covered - height - 24
        width: Math.min(Theme.columnWidth, home.width - 2 * Theme.sideGutter)
        spacing: 14

        Item {
            width: parent.width
            height: Math.max(intro.height, folderButton.height)

            Text {
                id: intro

                anchors.verticalCenter: parent.verticalCenter
                width: parent.width - folderButton.width - 16
                wrapMode: Text.Wrap
                text: "Ask about anything, or add a folder of books whenever you want."
                color: Theme.secondText
                font.pixelSize: Theme.sizeBody
            }

            Button {
                id: folderButton

                anchors.right: parent.right
                anchors.verticalCenter: parent.verticalCenter
                kind: "second"
                small: true
                label: "Choose folder"
                onClicked: home.library.chooseFolder()
            }
        }

        Flow {
            id: starterList

            width: parent.width
            spacing: Theme.chipGap

            Repeater {
                model: home.starters

                delegate: Chip {
                    required property string modelData

                    tone: "quiet"
                    text: modelData
                    maxWidth: starterList.width
                    onClicked: home.library.send(modelData)
                }
            }
        }
    }
}
