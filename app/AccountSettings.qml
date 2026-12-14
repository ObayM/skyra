pragma ComponentBehavior: Bound

import QtQuick

Item {
    id: section

    required property Library library
    readonly property bool signedIn: Account.state === "signed_in"
    readonly property bool confirming: confirm.opened || deleting.opened
    property double now: Date.now()
    property bool naming
    readonly property var books: Account.books
    readonly property string typedName: nameInput.text.trim().toLowerCase()
    readonly property bool goodName: /^[a-z0-9][a-z0-9_-]{2,29}$/.test(typedName)
    readonly property bool nameSaved: Account.publicOn && typedName === Account.publicName
    readonly property string host: Account.publicLink ? Account.publicLink.replace(/^https?:\/\//, "").replace(/@.*$/, "") : "skyra.obayy.dev/"
    readonly property string nameProblem: typedName && !goodName ? qsTr("Use 3 to 30 letters, numbers, - or _, starting with a letter or number.") : ({
        taken: qsTr("That name is taken. Try another one."),
        bad_name: qsTr("Use 3 to 30 letters, numbers, - or _, starting with a letter or number."),
        offline: qsTr("Skyra cannot save this without an internet connection. Check your connection and try again."),
        server: qsTr("Skyra cannot save this right now. Try again in a few minutes.")
    })[Account.profileProblem] ?? ""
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

    function suggestedName() {
        const name = Account.email.split("@")[0].toLowerCase().replace(/[^a-z0-9_-]/g, "").replace(/^[-_]+/, "").slice(0, 30)
        return name.length >= 3 ? name : ""
    }

    function togglePublic() {
        if (Account.publicOn) {
            naming = false
            Account.setPublicSky(Account.publicName, false)
        } else if (naming) {
            naming = false
        } else if (Account.publicName) {
            Account.setPublicSky(Account.publicName, true)
        } else {
            naming = true
            nameInput.text = suggestedName()
            nameInput.forceActiveFocus()
        }
    }

    function saveName() {
        if (goodName && !Account.profileBusy)
            Account.setPublicSky(typedName, true)
    }

    function copyLink() {
        copier.text = Account.publicLink
        copier.selectAll()
        copier.copy()
        copied = true
        copiedTimer.restart()
    }

    property bool copied

    Connections {
        target: Account

        function onProfileChanged() {
            if (Account.publicOn)
                section.naming = false
            if (!nameInput.activeFocus)
                nameInput.text = Account.publicName
        }

        function onChanged() {
            if (Account.state !== "signed_in")
                deleting.close()
        }
    }

    TextEdit {
        id: copier

        visible: false
    }

    Timer {
        id: copiedTimer

        interval: 1600
        onTriggered: section.copied = false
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
            text: qsTr("Sign in to keep your chats, stars and books on each computer you use.")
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

        SettingsRow {
            width: parent.width
            label: qsTr("Public sky")
            detail: Account.publicOn ? qsTr("Anyone with the link sees your stars and how many you have, never what you study.")
                                     : qsTr("Share your stars at a link. It never shows what you study.")

            Switch {
                name: qsTr("Public sky")
                on: Account.publicOn || section.naming
                enabled: !Account.profileBusy
                onToggled: section.togglePublic()
            }
        }

        SettingsRow {
            visible: Account.publicOn || section.naming
            width: parent.width
            label: qsTr("Link")
            problem: section.nameProblem

            Row {
                spacing: 8

                Rectangle {
                    width: 300
                    height: 32
                    radius: Theme.radiusRow
                    color: Theme.surface
                    border.color: nameInput.activeFocus ? Theme.blueLight : Theme.inputLine

                    Text {
                        id: prefix

                        anchors.left: parent.left
                        anchors.leftMargin: 10
                        anchors.verticalCenter: parent.verticalCenter
                        text: section.host + "@"
                        color: Theme.faintText
                        font.pixelSize: Theme.sizeSecond
                    }

                    TextInput {
                        id: nameInput

                        anchors.left: prefix.right
                        anchors.right: parent.right
                        anchors.rightMargin: 10
                        anchors.verticalCenter: parent.verticalCenter
                        clip: true
                        readOnly: Account.profileBusy
                        color: readOnly ? Theme.secondText : Theme.text
                        selectionColor: Theme.selection
                        selectedTextColor: Theme.text
                        selectByMouse: true
                        maximumLength: 30
                        font.pixelSize: Theme.sizeSecond
                        Accessible.name: qsTr("Name in your link")
                        onAccepted: section.saveName()
                        Component.onCompleted: text = Account.publicName
                    }
                }

                Button {
                    visible: !section.nameSaved
                    small: true
                    enabled: section.goodName && !Account.profileBusy
                    label: Account.profileBusy ? qsTr("Saving") : qsTr("Save")
                    onClicked: section.saveName()
                }

                Button {
                    visible: section.nameSaved
                    kind: "second"
                    small: true
                    label: section.copied ? qsTr("Copied") : qsTr("Copy link")
                    onClicked: section.copyLink()
                }
            }
        }

        SettingsRow {
            width: parent.width
            label: qsTr("Delete account")
            detail: qsTr("Removes your chats, stars, books and public sky from Skyra's server. Everything on this computer stays.")

            Button {
                kind: "second"
                small: true
                label: qsTr("Delete account")
                onClicked: deleting.open()
            }
        }
    }

    AccountDialog {
        id: deleting

        Column {
            width: parent.width
            spacing: 14

            Text {
                width: parent.width
                horizontalAlignment: Text.AlignLeft
                text: qsTr("Delete your Skyra account?")
                color: Theme.text
                font.pixelSize: Theme.sizeHeading
                font.weight: Font.Medium
                font.letterSpacing: Theme.tracking
            }

            Text {
                width: parent.width
                horizontalAlignment: Text.AlignLeft
                wrapMode: Text.Wrap
                text: qsTr("Skyra removes your chats, stars, books and public sky from its server and signs you out on every computer. Nothing on this computer is deleted.")
                color: Theme.secondText
                font.pixelSize: Theme.sizeSecond
                lineHeightMode: Text.FixedHeight
                lineHeight: 21
            }

            Text {
                visible: text !== ""
                width: parent.width
                horizontalAlignment: Text.AlignLeft
                wrapMode: Text.Wrap
                text: Account.problem === "offline" ? qsTr("Skyra cannot delete your account without an internet connection. Check your connection and try again.")
                    : Account.problem !== "" ? qsTr("Skyra cannot delete your account right now. Try again in a few minutes.") : ""
                color: Theme.text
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
                    label: qsTr("Keep account")
                    onClicked: deleting.close()
                }

                Button {
                    small: true
                    enabled: !Account.busy
                    label: Account.busy ? qsTr("Deleting") : qsTr("Delete account")
                    onClicked: Account.deleteAccount()
                }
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
