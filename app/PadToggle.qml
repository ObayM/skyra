import QtQuick
import Pad

Button {
    property bool on

    small: true
    kind: "second"
    checked: on
    icon: PadTheme.penPath
    label: qsTr("Pad")
    Accessible.checkable: true
    Accessible.checked: checked
}
