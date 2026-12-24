import type { SceneIR } from "limn/engine/ir/types"
import { Scene } from "limn/react"
import { memo, useRef } from "react"
import { Boundary } from "./Boundary"
import type { Notation } from "./contract"
import { tell } from "./shell"
import { useWords } from "./words"

const SETTLE = 400

type Props = { about: string; scene: SceneIR; title?: string; notation: Notation; id?: string }

export const Figure = memo(function Figure({ about, scene, title, notation, id }: Props) {
  const { noScene } = useWords()
  const scope = useRef<Record<string, any>>({})
  const told = useRef("")
  const valuesNow = () => Object.fromEntries(Object.keys(scene.state ?? {}).map(name => [name, scope.current[name]]))

  const follow = (next: Record<string, any>) => {
    scope.current = next
    told.current ||= JSON.stringify(valuesNow())
  }

  const report = () => {
    const values = valuesNow()
    if (!id || JSON.stringify(values) === told.current) return
    told.current = JSON.stringify(values)
    tell({ type: "moved", id, values })
  }

  return (
    <Boundary about={about} instead={<p className="quiet">{noScene}</p>}>
      <div className="figure" dir="ltr" data-arabic={notation === "ar" || isArabic(title) || undefined} onPointerUp={() => setTimeout(report, SETTLE)}>
        <Scene ir={scene} title={title} onScopeChange={follow} />
      </div>
    </Boundary>
  )
})

const isArabic = (text = "") => /\p{Script=Arabic}/u.test(text)
