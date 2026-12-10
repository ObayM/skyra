pragma ComponentBehavior: Bound

import QtQuick
import Limn

Item {
    id: message

    required property int index
    required property string role
    required property string text
    required property string kind
    required property string resetsAt
    required property string title
    property bool rises
    property bool freeStudy
    property bool live

    signal retry

    implicitHeight: body.implicitHeight
    transform: Translate {
        id: shift
    }

    Loader {
        id: body

        width: parent.width
        sourceComponent: {
            switch (message.role) {
            case "learner":
                return bubble
            case "agent":
                return message.text.includes("$") ? mathReply : reply
            case "scene":
                return scene
            default:
                return note
            }
        }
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
        id: mathReply

        ProseText {
            markdown: message.text
            live: message.live
            color: Theme.text
            font.pixelSize: Theme.sizeBody
            lineHeight: Theme.bodyLineHeight
            paragraphGap: Theme.paragraphGap
        }
    }

    Component {
        id: scene

        SceneView {
            json: message.text
            title: message.title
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
