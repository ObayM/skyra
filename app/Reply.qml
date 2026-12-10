import QtQuick

TextEdit {
    id: reply

    property string markdown

    readOnly: true
    selectByMouse: true
    wrapMode: TextEdit.Wrap
    textFormat: TextEdit.RichText
    color: Theme.text
    font.pixelSize: Theme.sizeBody
    font.letterSpacing: Theme.tracking
    selectionColor: Theme.selection
    selectedTextColor: Theme.text

    function draw() {
        Prose.render(textDocument, markdown, Theme.bodyLineHeight, Theme.paragraphGap)
    }

    onMarkdownChanged: draw()
}
