import { useEffect } from "react"
import { View } from "react-native"
import * as Rules from "../../../app/reviews.mjs"
import type { Card, Grade } from "../data/records"
import type { Store } from "../data/store"
import { undo } from "../icons"
import { notationOf } from "../notation"
import { withPictures } from "../pictures"
import { dueCards, today, useSession } from "../session"
import { useStage, type Face } from "../stage"
import { useLook } from "../theme"
import { Button, buzz, Centred, IconButton, Txt } from "../ui"
import { useWords } from "../words"
import { Bar, Header } from "./Reader"

function faceOf(store: Store, card: Card): Face {
  const side = Rules.face(card)
  return {
    id: card.id,
    front: side.front,
    back: side.back,
    frontScene: withPictures(store, side.frontScene),
    backScene: withPictures(store, side.backScene),
    frontPicture: store.pictureUrl(side.frontPicture),
    backPicture: store.pictureUrl(side.backPicture),
    notation: notationOf(store, card),
    source: card.concept ?? "",
  }
}

const grades = [["again", 1], ["hard", 2], ["good", 3], ["easy", 4]] as const

export function Review({ store, onClose }: { store: Store; onClose: () => void }) {
  const words = useWords()
  const { colors } = useLook()
  const session = useSession(store)
  const { card, flipped, repeating, days, order, at, left } = session
  const { total, firstTime, past } = session.session

  const post = useStage(news => {
    if (news.type === "flipped" && news.id === card?.id) session.flip()
    else if (news.type === "graded" && news.id === card?.id) session.grade(news.grade)
  })

  const faces = () => order.map(id => store.card(id)).filter(known => known !== null).map(known => faceOf(store, known))

  useEffect(() => post({ type: "review", cards: faces(), at }), [])
  useEffect(() => post({ type: "go", cards: faces(), at, flipped }), [past.length, total])

  const grade = (value: Grade) => {
    if (value === 1) buzz.wrong()
    else buzz.tick()
    post({ type: "grade", grade: value })
    session.grade(value)
  }

  const flip = () => {
    post({ type: "flip" })
    session.flip()
  }

  const stillDue = card ? 0 : dueCards(store).length
  const tomorrow = card ? 0 : Rules.forecast(store.cards(), today(), 2)[1]
  const offered = repeating ? grades.filter(([, value]) => value === 1 || value === 3) : grades

  return (
    <View style={{ flex: 1 }} pointerEvents="box-none">
      <Header title={left ? words.count(repeating ? "repeats" : "left", left) : ""} share={total ? (total - left) / total : 1} onClose={onClose}>
        <IconButton path={undo} name={words.undo} disabled={!past.length} onPress={session.undo} />
      </Header>
      {card ? (
        <>
          <View style={{ flex: 1 }} pointerEvents="none" />
          <Bar>
            {flipped ? (
              <View style={{ flexDirection: "row", gap: 8 }}>
                {offered.map(([name, value]) => (
                  <Button key={name} label={words[name]} detail={repeating ? undefined : words.wait(days[value - 1])} kind={value === 3 ? "primary" : "second"} onPress={() => grade(value)} style={{ flex: 1, paddingHorizontal: 4, minHeight: 60 }} />
                ))}
              </View>
            ) : (
              <Button label={words.showAnswer} onPress={flip} style={{ minHeight: 60 }} />
            )}
          </Bar>
        </>
      ) : (
        <View style={{ flex: 1, backgroundColor: colors.night }}>
          <Centred>
            <Txt size={26} weight="semibold">{total ? words.knew(firstTime, total) : words.noneDue}</Txt>
            {stillDue || tomorrow ? <Txt size={17} color={colors.second}>{stillDue ? words.count("more", stillDue) : words.count("back", tomorrow)}</Txt> : null}
          </Centred>
          <Bar>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Button label={words.finish} kind={stillDue ? "second" : "primary"} onPress={onClose} style={{ flex: 1 }} />
              {stillDue ? <Button label={words.keepGoing} onPress={session.more} style={{ flex: 1 }} /> : null}
            </View>
          </Bar>
        </View>
      )}
    </View>
  )
}
