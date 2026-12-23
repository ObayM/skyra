pragma ComponentBehavior: Bound

import QtQuick
import Pad
import "notation.mjs" as Notation

FocusScope {
    id: box

    property string checkBlocked
    property string title: qsTr("Pad")
    property bool wide
    property int current
    property bool resting
    property bool marked
    property int wrongLine
    property var lines: []
    property string notation
    readonly property int count: lines.length
    readonly property bool empty: count === 0
    readonly property string checkReason: empty ? qsTr("Type your working first") : checkBlocked

    signal checkRequested
    signal edited

    function markWrong(line) {
        if (!lines.some(entry => entry.number === line))
            return false
        marked = true
        wrongLine = line
        resting = true
        return true
    }

    function markRight() {
        if (empty)
            return false
        marked = true
        wrongLine = 0
        resting = true
        return true
    }

    function clearMarks() {
        marked = false
        wrongLine = 0
    }

    function clear() {
        fill([])
        changed()
    }

    function save() {
        return JSON.stringify({ lines: lines.map(entry => entry.text) })
    }

    function load(json) {
        let saved
        try {
            saved = JSON.parse(json)
        } catch (error) {
            return false
        }
        if (!saved || typeof saved !== "object")
            return false
        fill(Array.isArray(saved.lines) ? saved.lines.map(String) : [])
        clearMarks()
        return true
    }

    function working() {
        return lines.map(entry => `${entry.number}. ${entry.text}`).join("\n")
    }

    function edit(index, cursor) {
        current = index
        resting = false
        const row = rows.itemAt(index) as MathLine
        row.input.forceActiveFocus()
        row.input.cursorPosition = cursor ?? row.input.length
        sheet.reveal(row)
    }

    function check() {
        if (checkReason)
            return
        tidy(true)
        checkRequested()
    }

    function entry(text) {
        const latex = Notation.toLatex(text)
        return { source: text, latex, typesets: latex !== "" && Typesetter.typesets("\\displaystyle " + latex, notation === "ar") }
    }

    function fill(texts) {
        entries.clear()
        resting = false
        for (const text of texts.length ? texts : [""])
            entries.append(entry(text))
        current = Math.min(current, entries.count - 1)
        refresh()
    }

    function put(index, text) {
        entries.set(index, entry(text))
    }

    function refresh() {
        const list = []
        for (let index = 0; index < entries.count; index++) {
            const row = entries.get(index)
            if (row.source.trim())
                list.push({ number: index + 1, text: row.source, latex: row.latex })
        }
        lines = list
    }

    function changed() {
        refresh()
        clearMarks()
        edited()
    }

    function blank(index) {
        return !entries.get(index).source.trim()
    }

    function moveTo(index, cursor) {
        if (index !== current && entries.count > 1 && blank(current)) {
            entries.remove(current)
            if (index > current)
                index--
            refresh()
        }
        edit(index, cursor)
    }

    function tidy(all) {
        for (let index = entries.count - 1; index >= 0 && entries.count > 1; index--) {
            if (blank(index) && (all || !(index === current && activeFocus))) {
                entries.remove(index)
                if (current >= index && current > 0)
                    current--
            }
        }
        refresh()
    }

    function split(index, at) {
        const text = entries.get(index).source
        put(index, text.slice(0, at))
        entries.insert(index + 1, entry(text.slice(at)))
        changed()
        edit(index + 1, 0)
    }

    function merge(index) {
        const above = entries.get(index - 1).source
        put(index - 1, above + entries.get(index).source)
        entries.remove(index)
        changed()
        edit(index - 1, above.length)
    }

    function step(index, by, cursor) {
        const target = index + by
        if (target >= 0 && target < entries.count)
            moveTo(target, Math.min(cursor, entries.get(target).source.length))
    }

    function pickBelow() {
        const last = entries.count - 1
        if (blank(last)) {
            moveTo(last)
            return
        }
        entries.append(entry(""))
        moveTo(last + 1)
    }

    implicitWidth: PadTheme.padWidth
    onActiveFocusChanged: if (!activeFocus) tidy()
    Component.onCompleted: if (entries.count === 0) fill([])

    ListModel {
        id: entries
    }

    Rectangle {
        anchors.fill: parent
        color: PadTheme.surface
        radius: PadTheme.radiusPad
        border.color: PadTheme.surfaceLine
    }

    Item {
        id: header

        z: 1
        y: box.wide ? parent.height - height : 0
        width: parent.width
        height: 56

        Text {
            anchors.left: parent.left
            anchors.leftMargin: 18
            y: 12 + (36 - height) / 2
            text: box.title
            color: PadTheme.text
            font.pixelSize: PadTheme.sizeBody
            font.weight: Font.DemiBold
        }

        PadButton {
            id: smallCheck

            visible: box.wide
            small: true
            anchors.right: parent.right
            anchors.rightMargin: 12
            anchors.verticalCenter: parent.verticalCenter
            label: qsTr("Check my work")
            enabled: !box.checkReason
            onClicked: box.check()
        }

        PadTool {
            anchors.right: box.wide ? smallCheck.left : parent.right
            anchors.rightMargin: 12
            y: 12
            tipAbove: box.wide
            icon: PadTheme.clearPath
            name: qsTr("Clear pad")
            enabled: !box.empty
            onClicked: confirm.shown = true
        }
    }

    Flickable {
        id: sheet

        function reveal(row) {
            if (row.y < contentY)
                contentY = row.y
            else if (row.y + row.height + 12 > contentY + height)
                contentY = Math.min(row.y + row.height + 12 - height, contentHeight - height)
        }

        y: box.wide ? 12 : header.height
        height: (box.wide ? header.y : footer.y) - y
        anchors.left: parent.left
        anchors.right: parent.right
        anchors.leftMargin: 1
        anchors.rightMargin: 1
        LayoutMirroring.enabled: false
        LayoutMirroring.childrenInherit: true
        clip: true
        contentWidth: width
        contentHeight: Math.max(height, column.height + 40)
        interactive: contentHeight > height
        boundsBehavior: Flickable.StopAtBounds

        TapHandler {
            onTapped: point => {
                if (point.position.y > column.height)
                    box.pickBelow()
            }
        }

        Column {
            id: column

            width: sheet.width

            Repeater {
                id: rows

                model: entries

                delegate: MathLine {
                    id: line

                    width: column.width
                    current: index === box.current
                    notation: box.notation
                    alone: rows.count === 1
                    resting: box.resting
                    wrong: box.marked && box.wrongLine === index + 1
                    correct: box.marked && source.trim() !== "" && (box.wrongLine === 0 || index + 1 < box.wrongLine)
                    faded: box.marked && box.wrongLine > 0 && index + 1 > box.wrongLine
                    onTyped: text => {
                        box.put(index, text)
                        box.changed()
                    }
                    onSplit: at => box.split(index, at)
                    onMerge: box.merge(index)
                    onStep: by => box.step(index, by, input.cursorPosition)
                    onCheckAsked: box.check()
                    onPicked: box.moveTo(index)
                    onWoke: box.resting = false
                    onHeightChanged: if (editing) sheet.reveal(line)
                }
            }
        }
    }

    Rectangle {
        anchors.top: sheet.top
        x: 1
        width: parent.width - 2
        height: 1
        color: PadTheme.line
        opacity: sheet.contentY > 0 ? 1 : 0

        Behavior on opacity {
            NumberAnimation {
                duration: PadTheme.hoverDuration
            }
        }
    }

    Column {
        x: 40
        width: parent.width - 80
        anchors.verticalCenter: sheet.verticalCenter
        spacing: 14
        opacity: box.empty ? 1 : 0
        visible: opacity > 0

        Behavior on opacity {
            NumberAnimation {
                duration: box.empty ? PadTheme.dialogDuration : PadTheme.dialogDuration * PadTheme.leaveFactor
            }
        }

        PadArt {
            anchors.horizontalCenter: parent.horizontalCenter
            opacity: 0.8
        }

        Text {
            width: parent.width
            horizontalAlignment: Text.AlignHCenter
            wrapMode: Text.Wrap
            text: qsTr("Type your working here, one step per line")
            color: PadTheme.faintText
            font.pixelSize: PadTheme.sizeBody
        }
    }

    Text {
        anchors.horizontalCenter: parent.horizontalCenter
        anchors.bottom: sheet.bottom
        anchors.bottomMargin: 4
        color: PadTheme.secondText
        font.pixelSize: PadTheme.sizeSecond
        opacity: box.checkReason ? 1 : 0

        Binding on text {
            value: box.checkReason
            when: box.checkReason !== ""
            restoreMode: Binding.RestoreNone
        }

        Behavior on opacity {
            NumberAnimation {
                duration: PadTheme.hoverDuration
            }
        }
    }

    Item {
        id: footer

        anchors.bottom: parent.bottom
        width: parent.width
        height: checkButton.height + 24
        visible: !box.wide

        PadButton {
            id: checkButton

            x: 12
            y: 12
            width: parent.width - 24
            label: qsTr("Check my work")
            enabled: !box.checkReason
            onClicked: box.check()
        }
    }

    MouseArea {
        z: 2
        anchors.fill: parent
        enabled: confirm.shown
        onPressed: confirm.shown = false
    }

    Rectangle {
        id: confirm

        property bool shown
        property Item returnFocus

        z: 3
        anchors.right: parent.right
        anchors.rightMargin: 12
        y: box.wide ? header.y - height + 4 : header.height - 4
        width: Math.max(question.implicitWidth, choices.implicitWidth) + 32
        height: confirmColumn.implicitHeight + 32
        radius: PadTheme.radiusCard
        color: PadTheme.raised
        border.color: PadTheme.inputLine
        transformOrigin: box.wide ? Item.Bottom : LayoutMirroring.enabled ? Item.TopLeft : Item.TopRight
        opacity: shown ? 1 : 0
        scale: shown || !PadTheme.motion ? 1 : 0.96
        visible: opacity > 0
        Keys.onEscapePressed: shown = false
        onShownChanged: {
            if (shown) {
                returnFocus = Window.activeFocusItem
                forceActiveFocus()
            } else if (returnFocus) {
                returnFocus.forceActiveFocus()
            }
        }

        Behavior on opacity {
            NumberAnimation {
                duration: confirm.shown ? PadTheme.dialogDuration : PadTheme.dialogDuration * PadTheme.leaveFactor
            }
        }

        Behavior on scale {
            NumberAnimation {
                duration: confirm.shown ? PadTheme.dialogDuration : PadTheme.dialogDuration * PadTheme.leaveFactor
                easing.type: Easing.Bezier
                easing.bezierCurve: PadTheme.ease
            }
        }

        Column {
            id: confirmColumn

            x: 16
            y: 16
            spacing: 14

            Text {
                id: question

                text: qsTr("Clear everything on the pad?")
                color: PadTheme.text
                font.pixelSize: PadTheme.sizeNote
            }

            Row {
                id: choices

                anchors.right: parent.right
                spacing: 8

                PadButton {
                    small: true
                    kind: "second"
                    label: qsTr("Keep working")
                    onClicked: confirm.shown = false
                }

                PadButton {
                    small: true
                    label: qsTr("Clear pad")
                    onClicked: {
                        confirm.shown = false
                        box.clear()
                        box.edit(0)
                    }
                }
            }
        }
    }
}
