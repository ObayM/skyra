import type { SceneIR } from "limn/engine/ir/types"
import { Scene } from "limn/react"
import { memo } from "react"
import { Boundary } from "./Boundary"
import type { Notation } from "./contract"
import { useWords } from "./words"

export const Figure = memo(function Figure({ about, scene, title, notation }: { about: string; scene: SceneIR; title?: string; notation: Notation }) {
  const { noScene } = useWords()
  return (
    <Boundary about={about} instead={<p className="quiet">{noScene}</p>}>
      <div className="figure" dir="ltr" data-arabic={notation === "ar" || isArabic(title) || undefined}>
        <Scene ir={scene} title={title} />
      </div>
    </Boundary>
  )
})

const isArabic = (text = "") => /\p{Script=Arabic}/u.test(text)
