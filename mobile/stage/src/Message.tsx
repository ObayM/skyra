import { memo, useEffect } from "react"
import { Boundary } from "./Boundary"
import { wordLead } from "./clean"
import type { Message as Saved, Notation } from "./contract"
import { Exercise } from "./Exercise"
import { Figure } from "./Figure"
import { Prose } from "./Prose"
import { Notated } from "./Settings"
import { fault } from "./shell"
import { useWords } from "./words"

type Props = { message: Saved; notation: Notation }

export const Message = memo(function Message({ message, notation }: Props) {
  const { noMessage } = useWords()
  return (
    <Boundary about={`${message.role} ${message.id}`} instead={<p className="quiet">{noMessage}</p>}>
      <Notated notation={notation} maths={textsIn(message.text ?? message.pose?.exercise).join("\n")}>
        <Body message={message} notation={notation} />
      </Notated>
    </Boundary>
  )
})

function Body({ message, notation }: Props) {
  const { padLine } = useWords()
  switch (message.role) {
    case "learner":
      return (
        <p className="bubble" dir={wordLead(message.text) > 0 ? "rtl" : "ltr"}>
          {message.text}
        </p>
      )
    case "agent":
      return <Prose text={message.text} rtl={notation === "ar"} />
    case "scene":
      return <Figure about={`scene ${message.id}`} scene={message.scene} title={message.title} notation={notation} />
    case "exercise":
      return <Exercise message={message} notation={notation} />
    case "pad":
      return <p className="quiet">{padLine(message.wrong)}</p>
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
