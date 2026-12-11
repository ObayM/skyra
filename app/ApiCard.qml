import QtQuick

Rectangle {
    id: card

    required property Library library
    readonly property string status: library.statusOf("api")
    readonly property string problem: Agent.agents.api?.problem ?? ""
    readonly property int count: library.modelsOf("api").length
    readonly property var presets: [
        { value: "openrouter", label: "OpenRouter", url: "https://openrouter.ai/api/v1" },
        { value: "vercel", label: "Vercel AI Gateway", url: "https://ai-gateway.vercel.sh/v1" },
        { value: "openai", label: "OpenAI", url: "https://api.openai.com/v1" },
        { value: "local", label: qsTr("Local"), url: "http://localhost:11434/v1" },
        { value: "custom", label: qsTr("Custom"), url: "" }
    ]
    property string preset: "openrouter"
    readonly property bool editable: preset === "local" || preset === "custom"
    readonly property bool menuOpen: service.open
    readonly property string summary: {
        if (status === "ready" && problem === "offline")
            return qsTr("Skyra cannot reach this address. Check it, then connect again.")
        if (status === "ready" && problem === "limit")
            return qsTr("This key reached its limit for now.")
        if (status === "ready" && problem)
            return qsTr("Skyra could not read the model list from this address.")
        if (status === "ready")
            return count === 1 ? qsTr("Connected, 1 model") : qsTr("Connected, %1 models").arg(count)
        if (problem === "signed_out")
            return qsTr("The key did not work. Check it, then connect again.")
        return qsTr("Use your own key from OpenRouter, Vercel AI Gateway or OpenAI, or a model on this computer.")
    }

    component Field: Rectangle {
        id: field

        property alias text: input.text
        property alias echoMode: input.echoMode
        property alias readOnly: input.readOnly
        property string hint
        property string name

        width: Math.min(320, card.width * 0.55)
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
            color: readOnly ? Theme.secondText : Theme.text
            selectionColor: Theme.selection
            selectedTextColor: Theme.text
            selectByMouse: true
            font.pixelSize: Theme.sizeSecond
            Accessible.name: field.name
            onAccepted: card.connect()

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

    function urlOf(value) {
        return presets.find(option => option.value === value)?.url ?? ""
    }

    function connect() {
        Agent.setApi(preset, address.text, key.text)
    }

    implicitHeight: column.height
    radius: Theme.radiusCard
    color: Theme.surface
    border.color: Theme.surfaceLine

    Component.onCompleted: {
        const saved = Agent.apiSetup()
        preset = presets.some(option => option.value === saved.preset) ? saved.preset : "openrouter"
        address.text = editable && saved.baseUrl ? saved.baseUrl : urlOf(preset)
        key.text = saved.key ?? ""
    }

    Column {
        id: column

        width: parent.width

        Item {
            width: parent.width
            implicitHeight: Math.max(words.height, connectButton.height) + 32
            height: implicitHeight

            AgentLogo {
                anchors.left: parent.left
                anchors.leftMargin: 20
                anchors.verticalCenter: parent.verticalCenter
                provider: "api"
                size: 24
            }

            Column {
                id: words

                anchors.left: parent.left
                anchors.leftMargin: 60
                anchors.verticalCenter: parent.verticalCenter
                width: parent.width - 60 - 18 - connectButton.width - 16

                Text {
                    anchors.left: parent.left
                    text: card.library.nameOf("api")
                    color: Theme.text
                    font.pixelSize: Theme.sizeBody
                    font.weight: Font.Medium
                    font.letterSpacing: Theme.tracking
                    lineHeightMode: Text.FixedHeight
                    lineHeight: Theme.bodyLineHeight
                }

                Text {
                    visible: card.status !== "checking"
                    width: parent.width
                    horizontalAlignment: Text.AlignLeft
                    wrapMode: Text.Wrap
                    text: card.summary
                    color: Theme.secondText
                    font.pixelSize: Theme.sizeSecond
                    lineHeightMode: Text.FixedHeight
                    lineHeight: 21
                }

                Item {
                    visible: card.status === "checking"
                    width: parent.width
                    height: 21

                    Rectangle {
                        anchors.left: parent.left
                        anchors.verticalCenter: parent.verticalCenter
                        width: 160
                        height: 10
                        radius: 5
                        color: Theme.line
                    }
                }
            }

            Button {
                id: connectButton

                anchors.right: parent.right
                anchors.rightMargin: 18
                anchors.verticalCenter: parent.verticalCenter
                kind: "second"
                small: true
                enabled: card.status !== "checking"
                label: qsTr("Connect")
                onClicked: card.connect()
            }
        }

        SettingsRow {
            width: parent.width
            label: qsTr("Service")

            Select {
                id: service

                name: qsTr("API service")
                value: card.preset
                options: card.presets
                onPicked: value => {
                    card.preset = value
                    address.text = card.urlOf(value)
                }
            }
        }

        SettingsRow {
            width: parent.width
            label: qsTr("Address")
            detail: card.preset === "local" ? qsTr("Ollama uses port 11434, LM Studio 1234.") : ""

            Field {
                id: address

                name: qsTr("API address")
                readOnly: !card.editable
                hint: "https://example.com/v1"
            }
        }

        SettingsRow {
            width: parent.width
            label: qsTr("Key")
            detail: qsTr("Saved only on this computer.")

            Field {
                id: key

                name: qsTr("API key")
                echoMode: TextInput.Password
                hint: card.preset === "local" ? qsTr("Not needed for most local models") : qsTr("Paste your key")
            }
        }
    }
}
