import { memo, useEffect } from "react"
import { Boundary } from "./Boundary"
import { wordLead } from "./clean"
import type { Message as Saved, Notation } from "./contract"
import { Cards } from "./Cards"
import { Exercise, type Turn } from "./Exercise"
import { Figure } from "./Figure"
import { Photo } from "./Photo"
import { Prose } from "./Prose"
import { Notated } from "./Settings"
import { fault } from "./shell"
import { useWords } from "./words"
import { Worked } from "./Worked"

type Props = { message: Saved; notation: Notation; onTurn?(turn: Turn): void }

export const Message = memo(function Message({ message, notation, onTurn }: Props) {
  const { noMessage } = useWords()
  return (
    <Boundary about={`${message.role} ${message.id}`} instead={<p className="quiet">{noMessage}</p>}>
      <Notated notation={notation} maths={textsIn(message.text ?? message.pose?.exercise ?? message.cards).join("\n")}>
        <Body message={message} notation={notation} onTurn={onTurn} />
      </Notated>
    </Boundary>
  )
})

function Body({ message, notation, onTurn }: Props) {
  const { padLine, switched, markLine, examLine } = useWords()
  switch (message.role) {
    case "learner":
      return (
        <>
          {message.photo && <Photo {...message.photo} about={message.text} />}
          <p className="bubble" dir={wordLead(message.text) > 0 ? "rtl" : "ltr"}>
            {message.text}
          </p>
        </>
      )
    case "agent":
      return <Prose text={message.text} rtl={notation === "ar"} />
    case "scene":
      return <Figure about={`scene ${message.id}`} scene={message.scene} title={message.title} notation={notation} id={message.id} />
    case "exercise":
      return message.pose.exercise.kind === "worked" ? <Worked message={message} notation={notation} onTurn={onTurn} /> : <Exercise message={message} notation={notation} onTurn={onTurn} />
    case "pad":
      return <p className="quiet">{padLine(message.wrong)}</p>
    case "switch":
      return <p className="quiet">{switched(message.text)}</p>
    case "cards":
      return <Cards message={message} notation={notation} />
    case "mark":
      return <p className="quiet">{markLine(message.number, message.result)}</p>
    case "exam_done":
      return <p className="quiet">{examLine(message.right, message.total)}</p>
    default:
      return <Unknown role={message.role} />
  }
}

function Unknown({ role }: { role: string }) {
  const { noMessage } = useWords()
  useEffect(() => {
    fault(`unknown message role: ${role}`)
  }, [role])
  return <p className="quiet">{noMessage}</p>
}

function textsIn(value: unknown): string[] {
  if (typeof value === "string") return [value]
  return value && typeof value === "object" ? Object.values(value).flatMap(textsIn) : []
}
