pragma ComponentBehavior: Bound

import QtQuick

Item {
    id: section

    required property Library library
    readonly property bool signedIn: Account.state === "signed_in"
    readonly property bool confirming: confirm.opened
    property double now: Date.now()
    readonly property var books: Account.books
    readonly property string booksLine: books.full ? qsTr("Your Skyra storage is full. New books stay on this computer.")
        : books.paused ? qsTr("Waiting for a connection that isn't metered. %n book(s) to sync.", "", books.up + books.down)
        : books.up + books.down > 0 ? qsTr("Syncing %n book(s).", "", books.up + books.down)
        : books.checking > 0 ? qsTr("Checking your books.")
        : qsTr("Your books are synced.")

    component Value: Text {
        color: Theme.secondText
        font.pixelSize: Theme.sizeSecond
        font.features: Theme.numbers
    }

    function since(iso) {
        if (!iso)
            return qsTr("Not yet")
        const minutes = Math.floor((now - new Date(iso)) / 60000)
        if (minutes < 2)
            return qsTr("Just now")
        if (minutes < 120)
            return qsTr("%n minutes ago", "", minutes)
        if (minutes < 24 * 60)
            return qsTr("%n hours ago", "", Math.floor(minutes / 60))
        return library.ago(iso)
    }

    implicitHeight: signedIn ? rows.height : out.height + 36

    Timer {
        interval: 30000
        repeat: true
        running: section.visible && section.signedIn
        onTriggered: section.now = Date.now()
    }

    Rectangle {
        anchors.fill: parent
        radius: Theme.radiusCard
        color: Theme.surface
        border.color: Theme.surfaceLine
    }

    Column {
        id: out

        visible: !section.signedIn
        x: 18
        y: 18
        width: parent.width - 36

        Text {
            width: parent.width
            horizontalAlignment: Text.AlignLeft
            text: qsTr("Your sky on every computer")
            color: Theme.text
            font.pixelSize: Theme.sizeBody
            font.weight: Font.Medium
            font.letterSpacing: Theme.tracking
            lineHeightMode: Text.FixedHeight
            lineHeight: Theme.bodyLineHeight
        }

        Text {
            width: parent.width
            bottomPadding: 14
            horizontalAlignment: Text.AlignLeft
            wrapMode: Text.Wrap
            text: qsTr("Sign in with your email to keep your chats, stars and books on each computer you use.")
            color: Theme.secondText
            font.pixelSize: Theme.sizeSecond
            lineHeightMode: Text.FixedHeight
            lineHeight: 21
        }

        AccountFlow {
            width: parent.width
        }
    }

    Column {
        id: rows

        visible: section.signedIn
        width: parent.width

        SettingsRow {
            width: parent.width
            first: true
            label: Account.email
            detail: qsTr("Signed in. Your chats, stars and books sync to each computer you sign in on.")

            Button {
                kind: "second"
                small: true
                label: qsTr("Sign out")
                onClicked: confirm.open()
            }
        }

        SettingsRow {
            width: parent.width
            label: qsTr("This computer")

            Value {
                text: Account.device
            }
        }

        SettingsRow {
            visible: Account.lastSynced !== ""
            width: parent.width
            label: qsTr("Last synced")

            Value {
                text: section.since(Account.lastSynced)
            }
        }

        SettingsRow {
            width: parent.width
            label: qsTr("Books")
            detail: section.booksLine
        }

        SettingsRow {
            width: parent.width
            label: qsTr("Sync books on metered connections")
            detail: qsTr("When this is off, books wait for a connection that isn't metered. Chats and stars always sync.")

            Switch {
                name: qsTr("Sync books on metered connections")
                on: Account.booksOnMetered
                onToggled: Account.booksOnMetered = !on
            }
        }
    }

    AccountDialog {
        id: confirm

        Column {
            width: parent.width
            spacing: 14

            Text {
                width: parent.width
                horizontalAlignment: Text.AlignLeft
                text: qsTr("Sign out on this computer?")
                color: Theme.text
                font.pixelSize: Theme.sizeHeading
                font.weight: Font.Medium
                font.letterSpacing: Theme.tracking
            }

            Text {
                width: parent.width
                horizontalAlignment: Text.AlignLeft
                wrapMode: Text.Wrap
                text: qsTr("Nothing on this computer is deleted. Your chats, stars and books stay here, and stop syncing until you sign in again.")
                color: Theme.secondText
                font.pixelSize: Theme.sizeSecond
                lineHeightMode: Text.FixedHeight
                lineHeight: 21
            }

            Row {
                anchors.right: parent.right
                spacing: 8

                Button {
                    kind: "second"
                    small: true
                    label: qsTr("Stay signed in")
                    onClicked: confirm.close()
                }

                Button {
                    small: true
                    label: qsTr("Sign out")
                    onClicked: {
                        confirm.close()
                        Account.signOut()
                    }
                }
            }
        }
    }
}
