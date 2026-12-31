import { StrictMode, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { defaultTilt, dialHeight, dialWidth, drawDial } from './astrolabe'
import './astrolabe.css'

const cycle = 24000

function AstrolabePage() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const clock = useRef(cycle / 8)
  const [playing, setPlaying] = useState(() => !matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [tilt, setTilt] = useState(defaultTilt)

  useEffect(() => {
    const element = canvas.current!
    const context = element.getContext('2d')
    if (!context) return
    let frame = 0
    let previous = performance.now()
    const draw = () => drawDial(context, clock.current / cycle, tilt)
    const animate = (now: number) => {
      const elapsed = now - previous
      if (elapsed >= 1000 / 30 - 1) {
        clock.current = (clock.current + Math.min(elapsed, 100)) % cycle
        previous = now
        draw()
      }
      frame = requestAnimationFrame(animate)
    }
    const resize = new ResizeObserver(draw)
    resize.observe(element)
    draw()
    if (playing) frame = requestAnimationFrame(animate)
    return () => {
      cancelAnimationFrame(frame)
      resize.disconnect()
    }
  }, [playing, tilt])

  return (
    <main>
      <header>
        <div className="brand">
          <img src="/mark.svg" alt="" />
          Forma
        </div>
        <a href="./index.html">
          <span aria-hidden="true">←</span> 返回首页
        </a>
      </header>
      <canvas
        ref={canvas}
        width={dialWidth * 1.5}
        height={dialHeight * 1.5}
        role="img"
        aria-label="星盘法阵。右上方的太阳盘和左下方的月亮盘独立旋转，主盘内沿刻有一圈仿希伯来字形。"
      />
      <footer>
        <div className="title">
          <h1>Astrolabe</h1>星盘法阵
        </div>
        <div className="controls">
          <label>
            倾角
            <input
              type="range"
              min="42"
              max="68"
              value={tilt}
              aria-valuetext={tilt + ' 度'}
              onChange={(event) => setTilt(event.currentTarget.valueAsNumber)}
            />
            <span>{tilt}°</span>
          </label>
          <button aria-label={playing ? '暂停旋转' : '开始旋转'} onClick={() => setPlaying(!playing)}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d={playing ? 'M7 5h3v14H7zM14 5h3v14h-3z' : 'M6 4v16l13-8z'} />
            </svg>
          </button>
        </div>
      </footer>
    </main>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AstrolabePage />
  </StrictMode>,
)
