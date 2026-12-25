import { useImperativeHandle, useRef, useState, type Ref, type SyntheticEvent } from "react"
import { createRoot } from "react-dom/client"
import { flushSync } from "react-dom"
import type { Look, ToStage } from "./contract"
import { grown } from "./grow"
import { Lesson, type LessonActions } from "./Lesson"
import { Review, type ReviewActions } from "./Review"
import { SettingsProvider } from "./Settings"
import { fault, tell } from "./shell"

type Receiver = { take(message: ToStage): void }
type Opened = Extract<ToStage, { type: "lesson" }>

function Stage({ receiver }: { receiver: Ref<Receiver> }) {
  const [look, setLook] = useState<Look>({ theme: "dark", motion: true, language: "en", scale: 1 })
  const [lesson, setLesson] = useState<Opened | null>(null)
  const review = useRef<ReviewActions>(null)
  const reader = useRef<LessonActions>(null)
  const opened = useRef(0)

  useImperativeHandle(receiver, () => ({
    take(message) {
      switch (message.type) {
        case "look":
          document.documentElement.style.fontSize = `${16 * message.scale}px`
          return setLook(message)
        case "lesson":
          opened.current++
          return setLesson(message)
        case "grow":
          flushSync(() => setLesson(known => known && grown(known, message)))
          return message.at === undefined ? undefined : reader.current?.go(message.at)
        case "press":
          return reader.current?.press()
        case "review":
          flushSync(() => setLesson(null))
          return review.current?.show(message.cards, message.at, message.flipped, message.still)
        case "go":
          return review.current?.go(message.cards, message.at, message.flipped)
        case "flip":
          return review.current?.flip()
        case "grade":
          return review.current?.grade(message.grade)
      }
    },
  }))

  return (
    <SettingsProvider value={look}>
      <div className="stage limn-root" data-look={look.theme} data-still={!look.motion || undefined} dir={look.language === "ar" ? "rtl" : "ltr"} lang={look.language} onErrorCapture={hidePicture}>
        {lesson ? <Lesson key={opened.current} steps={lesson.steps} first={lesson.at} notation={lesson.notation} title={lesson.title} tail={lesson.tail} canAsk={lesson.canAsk} actions={reader} /> : <Review actions={review} />}
      </div>
    </SettingsProvider>
  )
}

function hidePicture({ target }: SyntheticEvent) {
  const picture = target as HTMLElement
  picture.style.visibility = "hidden"
  fault(`picture did not load: ${(picture.getAttribute("src") ?? picture.getAttribute("href") ?? "").slice(0, 80)}`)
}

const FONTS = [
  ...[400, 500, 600].flatMap(weight => [`${weight} 16px "Limn Inter"`, `${weight} 16px "Limn IBM Plex Sans Arabic"`]),
  '16px "Limn Noto Sans Arabic"',
  '16px "Limn KaTeX_Main"',
  'italic 16px "Limn KaTeX_Math"',
]

async function open() {
  const receiver = { current: null as Receiver | null }
  const root = createRoot(document.getElementById("stage")!, { onUncaughtError: error => fault(String(error)) })
  flushSync(() => root.render(<Stage receiver={receiver} />))
  window.stage = { post: json => flushSync(() => receiver.current!.take(JSON.parse(json))) }
  window.addEventListener("error", event => fault(event.message))
  document.addEventListener("contextmenu", event => event.preventDefault())
  await Promise.allSettled(FONTS.map(font => document.fonts.load(font, "aس")))
  tell({ type: "ready" })
}

open()
