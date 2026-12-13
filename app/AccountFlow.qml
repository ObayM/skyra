pragma ComponentBehavior: Bound

import QtQuick

Column {
    id: flow

    readonly property bool coding: Account.state === "signing_in"
    readonly property string typed: email.text.trim()
    readonly property bool valid: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(typed)
    property bool resent

    readonly property bool googling: Account.state === "google"
    readonly property string waiting: !Account.busy ? ""
        : googling ? qsTr("Finish signing in with Google in your browser")
        : !coding ? qsTr("Sending a code to %1").arg(Account.email)
        : resent ? qsTr("Sending a new code")
        : qsTr("Checking the code")
    readonly property string problem: ({
        offline: qsTr("Skyra cannot sign you in without an internet connection. Check your connection and try again."),
        wrong_code: qsTr("That code does not match. Check the newest email from Skyra, or send a new code."),
        expired: qsTr("That code has run out. Send a new code."),
        too_many: qsTr("Skyra sent too many codes to this email. Try again in an hour."),
        server: qsTr("Skyra cannot sign you in right now. Try again in a few minutes."),
        google_failed: qsTr("Google did not sign you in. Try again, or use your email.")
    })[Account.problem] ?? ""
    readonly property string reason: googling ? ""
        : coding ? (code.text.length < 6 ? qsTr("Type the 6-digit code from the email") : "")
        : !typed ? qsTr("Type your email first")
        : !valid ? qsTr("Type your whole email, like name@example.com")
        : ""

    component Field: Rectangle {
        id: field

        property alias text: input.text
        property alias hints: input.inputMethodHints
        property alias letterSpacing: input.font.letterSpacing
        property string hint
        property string name

        signal accepted
        signal edited

        function take() {
            input.forceActiveFocus()
        }

        function selectAll() {
            input.selectAll()
        }

        height: 36
        radius: Theme.radiusRow
        color: Theme.surface
        border.color: input.activeFocus ? Theme.blueLight : Theme.inputLine

        TextInput {
            id: input

            anchors.left: parent.left
            anchors.leftMargin: 12
            width: parent.width - 24
            anchors.verticalCenter: parent.verticalCenter
            horizontalAlignment: TextInput.AlignLeft
            clip: true
            readOnly: Account.busy
            color: readOnly ? Theme.secondText : Theme.text
            selectionColor: Theme.selection
            selectedTextColor: Theme.text
            selectByMouse: true
            font.pixelSize: Theme.sizeSecond
            font.features: Theme.numbers
            Accessible.name: field.name
            onAccepted: field.accepted()
            onTextEdited: field.edited()

            Text {
                visible: !input.text && !input.preeditText
                width: parent.width
                horizontalAlignment: Text.AlignLeft
                elide: Text.ElideRight
                text: field.hint
                color: Theme.faintText
                font: input.font
            }
        }
    }

    function focusField() {
        (coding ? code : email).take()
    }

    function send() {
        if (valid && !Account.busy)
            Account.signIn(typed)
    }

    function sendAgain() {
        resent = true
        Account.signIn(Account.email)
    }

    function check() {
        if (code.text.length === 6 && !Account.busy)
            Account.verify(code.text)
    }

    spacing: 10
    Component.onCompleted: email.text = Account.email
    onCodingChanged: {
        resent = false
        code.text = ""
        if (coding && visible)
            code.take()
    }

    Connections {
        target: Account

        function onChanged() {
            if (Account.problem === "wrong_code")
                code.selectAll()
        }
    }

    Text {
        visible: flow.coding
        width: parent.width
        horizontalAlignment: Text.AlignLeft
        wrapMode: Text.Wrap
        text: flow.resent && !Account.busy ? qsTr("Skyra sent a new code to %1.").arg(Account.email) : qsTr("Skyra sent a 6-digit code to %1. It can take a minute to arrive.").arg(Account.email)
        color: Theme.secondText
        font.pixelSize: Theme.sizeSecond
        lineHeightMode: Text.FixedHeight
        lineHeight: 21
    }

    Item {
        width: parent.width
        height: 36

        Field {
            id: email

            anchors.left: parent.left
            visible: !flow.coding
            width: parent.width - action.width - 10
            hint: qsTr("Your email")
            name: qsTr("Email")
            hints: Qt.ImhEmailCharactersOnly | Qt.ImhNoAutoUppercase
            onAccepted: flow.send()
        }

        Field {
            id: code

            anchors.left: parent.left
            visible: flow.coding
            width: parent.width - action.width - 10
            hint: qsTr("6-digit code")
            name: qsTr("Sign-in code")
            hints: Qt.ImhDigitsOnly
            letterSpacing: 2
            onEdited: {
                text = text.replace(/[٠-٩]/g, digit => digit.charCodeAt(0) - 0x660).replace(/\D/g, "").slice(0, 6)
                flow.check()
            }
            onAccepted: flow.check()
        }

        Button {
            id: action

            anchors.right: parent.right
            height: 36
            small: true
            enabled: !Account.busy && (flow.coding ? code.text.length === 6 : flow.valid)
            label: Account.problem === "offline" ? qsTr("Try again") : flow.coding ? qsTr("Sign in") : qsTr("Send code")
            onClicked: flow.coding ? flow.check() : flow.send()
        }
    }

    Text {
        readonly property string line: flow.waiting || flow.problem || flow.reason

        visible: line !== ""
        width: parent.width
        horizontalAlignment: Text.AlignLeft
        wrapMode: Text.Wrap
        text: line
        color: !flow.waiting && flow.problem ? Theme.text : Theme.secondText
        font.pixelSize: Theme.sizeSecond
        lineHeightMode: Text.FixedHeight
        lineHeight: 21
    }

    Row {
        visible: flow.coding
        spacing: 4

        Button {
            kind: "ghost"
            small: true
            enabled: !Account.busy
            label: qsTr("Use another email")
            onClicked: {
                Account.cancel()
                email.take()
            }
        }

        Button {
            kind: "ghost"
            small: true
            enabled: !Account.busy
            label: qsTr("Send new code")
            onClicked: flow.sendAgain()
        }
    }

    Row {
        visible: !flow.coding
        topPadding: 6
        spacing: 12

        Button {
            id: google

            kind: "second"
            small: true
            enabled: Account.google && (!Account.busy || flow.googling)
            label: flow.googling ? qsTr("Cancel") : qsTr("Continue with Google")
            onClicked: flow.googling ? Account.cancel() : Account.signInWithGoogle()
        }

        Text {
            visible: !Account.google
            anchors.verticalCenter: google.verticalCenter
            text: qsTr("Coming soon")
            color: Theme.faintText
            font.pixelSize: Theme.sizeSmall
        }
    }
}
