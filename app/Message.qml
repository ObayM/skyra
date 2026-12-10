pragma ComponentBehavior: Bound

import QtQuick

Item {
    id: message

    required property int index
    required property string role
    required property string text
    required property string kind
    required property string resetsAt
    property bool rises
    property bool freeStudy

    signal retry

    implicitHeight: body.implicitHeight
    transform: Translate {
        id: shift
    }

    Loader {
        id: body

        width: parent.width
        sourceComponent: message.role === "learner" ? bubble : message.role === "agent" ? reply : note
    }

    Component {
        id: bubble

        Bubble {
            text: message.text
        }
    }

    Component {
        id: reply

        Reply {
            markdown: message.text
        }
    }

    Component {
        id: note

        ErrorNote {
            kind: message.kind
            resetsAt: message.resetsAt
            freeStudy: message.freeStudy
            onRetry: message.retry()
        }
    }

    ParallelAnimation {
        id: arrive

        NumberAnimation {
            target: shift
            property: "y"
            from: Theme.arriveRise
            to: 0
            duration: Theme.arriveDuration
            easing.type: Easing.Bezier
            easing.bezierCurve: Theme.spring
        }
        NumberAnimation {
            target: message
            property: "opacity"
            from: 0
            to: 1
            duration: Theme.arriveDuration
            easing.type: Easing.Bezier
            easing.bezierCurve: Theme.ease
        }
    }

    Component.onCompleted: if (rises) arrive.start()
}
