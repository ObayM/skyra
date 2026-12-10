pragma ComponentBehavior: Bound

import QtQuick
import Limn

Flow {
    id: controls

    required property LimnScene scene

    leftPadding: 16
    rightPadding: 16
    bottomPadding: 14
    spacing: 8

    Repeater {
        model: controls.scene.controls

        Loader {
            id: entry

            required property var modelData

            width: modelData.as === "slider" ? controls.width - controls.leftPadding - controls.rightPadding : implicitWidth
            sourceComponent: modelData.as === "slider" ? slider : modelData.as === "toggle" ? toggle : modelData.as === "stepper" ? stepper : button

            Component {
                id: slider

                SceneSlider {
                    scene: controls.scene
                    control: entry.modelData
                }
            }

            Component {
                id: toggle

                SceneToggle {
                    scene: controls.scene
                    control: entry.modelData
                }
            }

            Component {
                id: stepper

                SceneStepper {
                    scene: controls.scene
                    control: entry.modelData
                }
            }

            Component {
                id: button

                SceneButton {
                    text: entry.modelData.label
                    onClicked: controls.scene.press(entry.modelData.index)
                }
            }
        }
    }
}
