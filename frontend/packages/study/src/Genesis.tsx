import { type Ref, memo, useEffect, useRef, useState } from 'react'
import { drawHand, duration, height, motion, width, layerWidth, type Side } from './handRaster'

const ticks = Array.from({ length: 180 }, (_, i) => (
  <path key={i} transform={`rotate(${i * 2})`} d={`M0 -309v${i % 15 === 0 ? 17 : i % 5 === 0 ? 9 : 4}`} />
))

const rays = Array.from({ length: 36 }, (_, i) => (
  <path key={i} transform={`rotate(${i * 10})`} d={`M0 13v${i % 3 === 0 ? 39 : 21}`} />
))

const Hand = memo(function Hand({ side }: { side: Side }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const ctx = ref.current!.getContext('2d')
    if (!ctx) return
    const image = ctx.createImageData(layerWidth, height)
    drawHand(image.data, side)
    ctx.putImageData(image, 0, 0)
  }, [side])
  return (
    <canvas
      ref={ref}
      className={side === -1 ? 'lower' : 'upper'}
      width={layerWidth}
      height={height}
      style={{ width: (layerWidth / width) * 100 + '%' }}
    />
  )
})

export const Hands = memo(function Hands() {
  return (
    <div className="hands" style={{ aspectRatio: width / height }}>
      <Hand side={-1} />
      <Hand side={1} />
    </div>
  )
})

const Guides = memo(function Guides() {
  return (
    <svg className="guides" viewBox="-952 -476 1904 952" fill="none" stroke="currentColor" aria-hidden="true">
      <g opacity=".25">
        <circle r="320" />
        <circle r="215" strokeDasharray="2 6" />
        <path d="M-910 0H910M0-414V414M-320-320 320 320M320-320-320 320" opacity=".5" />
        <path d="M-320-320H320V320H-320Z" strokeDasharray="3 9" opacity=".55" />
        <ellipse rx="609" ry="195" transform="rotate(-14)" />
        <g strokeWidth="1.4">{ticks}</g>
      </g>
      <g opacity=".6">
        <path d="M-328-320h16m-8-8v16M312-320h16m-8-8v16M-328 320h16m-8-8v16M312 320h16m-8-8v16" />
        <path d="M-6-320l6-6 6 6-6 6zM-6 320l6-6 6 6-6 6z" />
      </g>
      <g className="orbit">
        <circle r="320" stroke="#efaa61" strokeDasharray="88 191 2 49 2 1200 2 900" opacity=".7" />
        <circle cx="320" r="3.2" fill="#ffc37d" stroke="none" />
        <circle cx="-320" r="3.2" fill="#ffc37d" stroke="none" />
      </g>
      <circle className="wave" r="1" stroke="#fca454" vectorEffect="non-scaling-stroke" />
    </svg>
  )
})

const Spark = memo(function Spark() {
  return (
    <svg className="spark" viewBox="-120 -120 240 240" aria-hidden="true">
      <defs>
        <radialGradient id="halo">
          <stop stopColor="#fff5bb" />
          <stop offset=".07" stopColor="#ff932d" stopOpacity=".95" />
          <stop offset=".29" stopColor="#ff7719" stopOpacity=".34" />
          <stop offset="1" stopColor="#f57219" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle r="119" fill="url(#halo)" />
      <g stroke="#ffbc6a" strokeWidth=".85" opacity=".85">
        {rays}
      </g>
      <path d="M0-92Q1-4 5-3L40 0 5 3Q1 4 0 92Q-1 4-5 3L-40 0-5-3Q-1-4 0-92" fill="#ffdd92" />
      <circle r="6" fill="#fffceb" />
    </svg>
  )
})

type Props = {
  playing: boolean
  onPlay: () => void
  immersive: boolean
  onExpand: () => void
  expandRef: Ref<HTMLButtonElement>
}

export default function Genesis({ playing, onPlay, immersive, onExpand, expandRef }: Props) {
  const [time, setTime] = useState(4.5)
  const [scrubbing, setScrubbing] = useState(false)

  useEffect(() => {
    if (!playing || scrubbing) return
    let frame: number
    let previous = performance.now()
    const step = (now: number) => {
      const elapsed = now - previous
      if (elapsed >= 1000 / 30 - 1) {
        setTime((t) => (t + Math.min(elapsed, 100) / 1000) % duration)
        previous = now
      }
      frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [playing, scrubbing])

  const { reach, spark, dx, dy } = motion(time)
  const sceneStyle = {
    '--travel-x': (100 * dx) / layerWidth + '%',
    '--travel-y': (100 * dy) / height + '%',
    '--turn': (time / duration) * 360 + 'deg',
    '--flare': 0.32 + reach * 0.33 + spark * 0.55,
    '--wave': 45 + reach * 222,
    '--wave-opacity': 0.35 * Math.sin(Math.PI * reach),
  } as React.CSSProperties

  return (
    <main className="genesis">
      <div
        className="composition"
        style={sceneStyle}
        role="img"
        aria-label="亚当的左手从左下方伸出，上帝的右手从右上方伸出。两只手的拇指都在前侧，只有食指向中央伸展，其余手指自然下弯。一点金光在食指之间亮起。"
      >
        <Guides />
        <Hands />
        <Spark />
      </div>
      <div className="caption">
        <h1>Genesis</h1>
        <span>创世纪</span>
      </div>
      <div className="transport">
        <button className="circle" aria-label={playing ? '暂停动画' : '播放动画'} onClick={onPlay}>
          <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
            <path d={playing ? 'M7 5h3v14H7zM14 5h3v14h-3z' : 'M6 4v16l13-8z'} />
          </svg>
        </button>
        <span>00:{String(Math.floor(time)).padStart(2, '0')}</span>
        <input
          type="range"
          aria-label="动画进度"
          aria-valuetext={time.toFixed(1) + ' 秒'}
          min="0"
          max={duration}
          step=".01"
          value={time}
          style={{ '--progress': (time / duration) * 100 + '%' } as React.CSSProperties}
          onChange={(event) => setTime(event.currentTarget.valueAsNumber)}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId)
            setScrubbing(true)
          }}
          onLostPointerCapture={() => setScrubbing(false)}
        />
        <span>00:{duration}</span>
        {!immersive && (
          <button ref={expandRef} className="expand" aria-label="沉浸观看" onClick={onExpand}>
            <svg
              width="21"
              height="21"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              aria-hidden="true"
            >
              <path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6" />
            </svg>
          </button>
        )}
      </div>
    </main>
  )
}
