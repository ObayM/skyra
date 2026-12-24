import { useEffect, useState } from "react"
import { Alert, Keyboard, View } from "react-native"
import type { Card, Subject } from "../data/records"
import type { Store } from "../data/store"
import { Bar, Header } from "../screens/Reader"
import { today } from "../session"
import { useStage } from "../stage"
import { Button, buzz, IconButton } from "../ui"
import { useBack } from "./back"
import { changesIn, draftOf, editOf, isChanged, isReady, shownIn } from "./edit"
import { faceOf } from "./face"
import { Form } from "./Form"
import { trash } from "./icons"
import { daysUntil } from "./lists"
import { useWords, type Words } from "./words"

export type Opened = { id: string | null; subject: string; onRemove: (id: string) => void }

const subjectOf = (subjects: Subject[], id?: string) => subjects.find(subject => subject.id === id)

const titleFor = (card: Card, subjects: Subject[], words: Words) =>
  `\u2068${subjectOf(subjects, card.subject)?.name ?? words.freeStudy}\u2069 · ${words.returns(daysUntil(card, today()))}`

export function CardPage({ store, opened, onClose }: { store: Store; opened: Opened; onClose: () => void }) {
  const words = useWords()
  const subjects = store.subjects()
  const card = opened.id ? store.card(opened.id) : null
  const fresh = () => editOf(card, subjectOf(subjects, card ? card.subject : opened.subject)?.id ?? "")
  const [mode, setMode] = useState<"seen" | "written" | "previewed">(opened.id ? "seen" : "written")
  const [start, setStart] = useState(fresh)
  const [edit, setEdit] = useState(start)
  const [at, setAt] = useState(0)
  const ready = isReady(edit)

  const post = useStage(() => {})

  const preview = () => {
    const shown = shownIn(card, edit, at)
    return faceOf(store, opened.id ?? "new", { concept: card?.concept, subject: edit.subject }, { ...shown, front: shown.front.trim() || words.questionHere, back: shown.back.trim() || words.answerHere })
  }

  const face = mode === "previewed" ? preview() : mode === "seen" && card ? faceOf(store, card.id, card, card) : null
  const drawn = JSON.stringify(face)
  useEffect(() => {
    if (face) post({ type: "review", cards: [face], at: 0, flipped: true, still: true })
  }, [drawn])

  const gone = mode === "seen" && !card
  useEffect(() => {
    if (gone) onClose()
  }, [gone])

  const write = () => {
    const next = fresh()
    setStart(next)
    setEdit(next)
    setAt(0)
    setMode("written")
  }

  const finish = () => (card ? setMode("seen") : onClose())

  const leave = () => {
    if (mode === "seen") return onClose()
    if (mode === "previewed") return setMode("written")
    if (!isChanged(start, edit)) return finish()
    Alert.alert(words.notSaved, undefined, [{ text: words.keepEditing }, { text: words.discard, onPress: finish }], { cancelable: true })
  }
  useBack(true, leave)

  const save = () => {
    if (card) {
      const changes = changesIn(start, edit)
      if (Object.keys(changes).length) store.change(card.id, changes)
    } else store.add(draftOf(edit))
    Keyboard.dismiss()
    buzz.tick()
    finish()
  }

  const show = () => {
    Keyboard.dismiss()
    setMode("previewed")
  }

  const title = mode === "previewed" ? words.preview : mode === "written" ? (opened.id ? words.editCard : words.newCard) : card ? titleFor(card, subjects, words) : ""

  return (
    <View style={{ flex: 1 }} pointerEvents="box-none">
      <Header title={title} share={0} onClose={leave}>
        {mode === "seen" && card ? <IconButton path={trash} name={words.deleteCard} onPress={() => opened.onRemove(card.id)} /> : null}
      </Header>
      {mode === "written" ? <Form card={card} edit={edit} at={at} subjects={subjects} onEdit={setEdit} onVersion={setAt} /> : <View style={{ flex: 1 }} pointerEvents="none" />}
      <Bar>
        {mode === "seen" ? (
          <Button label={words.editCard} kind="second" onPress={write} style={{ minHeight: 60 }} />
        ) : (
          <View style={{ flexDirection: "row", gap: 8 }}>
            {mode === "written" ? <Button label={words.preview} kind="second" onPress={show} style={{ flex: 1, minHeight: 60 }} /> : <Button label={words.keepEditing} kind="second" onPress={() => setMode("written")} style={{ flex: 1, minHeight: 60 }} />}
            <Button label={words.saveCard} detail={ready ? undefined : words.writeBoth} disabled={!ready} onPress={save} style={{ flex: 1, minHeight: 60 }} />
          </View>
        )}
      </Bar>
    </View>
  )
}
