pragma ComponentBehavior: Bound

import QtQuick

Row {
    id: progress

    required property Chat chat
    required property var names
    readonly property var stats: Sky.progress(chat?.chatId ?? "", chat?.plan ?? null)

    function pointOf(skill) {
        const marker = markers.itemAt(names.findIndex(name => Sky.key(name) === Sky.key(skill)))
        return marker && marker.visible ? marker.mapToItem(parent, marker.width / 2, marker.height / 2) : null
    }

    visible: !!chat && !chat.exam && (names.length > 0 || stats.lit > 0)
    height: visible ? 44 : 0
    spacing: 7

    Repeater {
        id: markers

        model: progress.names.length <= 12 ? progress.names : []

        delegate: Star {
            required property string modelData

            y: (progress.height - height) / 2
            size: 15
            color: Sky.lit(progress.chat?.chatId ?? "", modelData) ? Theme.gold : Theme.surfaceInputLineHover
        }
    }

    Text {
        anchors.verticalCenter: parent.verticalCenter
        color: Theme.secondText
        font.pixelSize: Theme.sizeSmall
        text: progress.stats.total ? qsTr("%1 of %2 concepts").arg(progress.stats.lit).arg(progress.stats.total) : qsTr("%1 ★").arg(progress.stats.lit)
    }
}
