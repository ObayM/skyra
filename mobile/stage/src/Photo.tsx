type Props = { src?: string; box?: [number, number, number, number]; about: string }

const share = (value: number) => `${value * 100}%`

export function Photo({ src, box, about }: Props) {
  return (
    <div className="photo" data-empty={!src || undefined}>
      {src && <img src={src} alt={about} />}
      {src && box && <span style={{ left: share(box[0]), top: share(box[1]), width: share(box[2] - box[0]), height: share(box[3] - box[1]) }} />}
    </div>
  )
}
