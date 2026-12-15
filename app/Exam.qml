pragma Singleton

import QtQuick

QtObject {
    readonly property var levels: ["exam", "hard", "brutal"]
    readonly property var counts: [5, 10, 20]
    readonly property string icon: "M168,152a8,8,0,0,1-8,8H96a8,8,0,0,1,0-16h64A8,8,0,0,1,168,152Zm-8-40H96a8,8,0,0,0,0,16h64a8,8,0,0,0,0-16Zm56-64V216a16,16,0,0,1-16,16H56a16,16,0,0,1-16-16V48A16,16,0,0,1,56,32H92.26a47.92,47.92,0,0,1,71.48,0H200A16,16,0,0,1,216,48ZM96,64h64a32,32,0,0,0-64,0ZM200,48H173.25A47.93,47.93,0,0,1,176,64v8a8,8,0,0,1-8,8H88a8,8,0,0,1-8-8V64a47.93,47.93,0,0,1,2.75-16H56V216H200Z"

    function level(difficulty) {
        return ({ exam: qsTr("Exam level"), hard: qsTr("Hard"), brutal: qsTr("Brutal") })[difficulty] ?? ""
    }

    function about(difficulty) {
        return ({
            exam: qsTr("Like the real exam, in the style of any past papers in your folder."),
            hard: qsTr("Above exam level. More steps, and two ideas in one question."),
            brutal: qsTr("The hardest questions the syllabus allows, with chapters combined.")
        })[difficulty] ?? ""
    }

    function title(difficulty, covers) {
        return ({ exam: qsTr("Exam · %1"), hard: qsTr("Hard exam · %1"), brutal: qsTr("Brutal exam · %1") })[difficulty].arg(covers)
    }

    function score(right, total) {
        return qsTr("%1 of %2 right").arg(right).arg(total)
    }

    function question(number, total) {
        return qsTr("Question %1 of %2").arg(number).arg(total)
    }

    function detail(exam, marked) {
        if (exam.done)
            return score(exam.done.right, exam.done.total)
        return question(Math.min(marked + 1, exam.count), exam.count)
    }

    function result(result) {
        return ({ right: qsTr("Right"), partly: qsTr("Partly right") })[result] ?? qsTr("Not yet")
    }

    function markLine(result, number) {
        return ({ right: qsTr("Question %1, right."), partly: qsTr("Question %1, partly right.") })[result]?.arg(number) ?? qsTr("Question %1, not yet.").arg(number)
    }

    function tone(result) {
        return result === "right" ? Theme.gold : result === "partly" ? Theme.text : Theme.softRed
    }
}
