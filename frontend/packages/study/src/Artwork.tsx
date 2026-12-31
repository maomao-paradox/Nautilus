import { useEffect, useRef } from 'react'
import { drawSculpture, works } from './sculpture'

type Props = { index: number; playing: boolean }

function renderer(context: CanvasRenderingContext2D, index: number) {
  const work = works[index]
  if (!('createSignal' in work)) {
    return (seconds: number) => drawSculpture(context, index, (seconds * Math.PI) / 16)
  }

  const { width, height } = context.canvas
  const radius = Math.max(1, Math.floor(250 * Math.min(width / 710, height / 654)))
  const signal = work.createSignal(radius)
  const image = context.createImageData(signal.width, signal.height)
  const x = Math.round((width - signal.width) / 2)
  const y = Math.round((height - signal.height) / 2)
  return (seconds: number) => {
    signal.render(image.data, seconds)
    context.putImageData(image, x, y)
  }
}

export default function Artwork({ index, playing }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const seconds = useRef(0)
  const draw = useRef<((seconds: number) => void) | null>(null)

  // Keep the surface and image buffer alive across pause and resume.
  useEffect(() => {
    const canvas = ref.current!
    const context = canvas.getContext('2d')
    if (!context) return
    seconds.current = 0
    const resize = () => {
      if (!canvas.clientWidth || !canvas.clientHeight) return
      const work = works[index]
      const scale = Math.min(canvas.clientWidth / 710, canvas.clientHeight / 654)
      // Bound the signal buffer on high-DPI displays while preserving its aspect ratio.
      const ratio = Math.min(window.devicePixelRatio, 2, 'pulseRate' in work ? 600 / (250 * scale) : Infinity)
      const width = Math.round(canvas.clientWidth * ratio)
      const height = Math.round(canvas.clientHeight * ratio)
      if (draw.current && canvas.width === width && canvas.height === height) return
      canvas.width = width
      canvas.height = height
      draw.current = renderer(context, index)
      draw.current(seconds.current)
    }
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    return () => {
      observer.disconnect()
      draw.current = null
    }
  }, [index])

  useEffect(() => {
    if (!playing) return
    const work = works[index]
    const interval = 1000 / ('pulseRate' in work ? work.pulseRate : 30)
    let frame = 0
    let previous = performance.now()
    const animate = (time: number) => {
      const elapsed = time - previous
      if (elapsed >= interval - 1) {
        // Advance a single slice even when a slow display misses a frame.
        if ('pulseRate' in work) {
          seconds.current += 1 / work.pulseRate
          previous = Math.max(previous + interval, time - interval)
        } else {
          seconds.current += Math.min(elapsed, 66) / 1000
          previous = time
        }
        draw.current?.(seconds.current)
      }
      frame = requestAnimationFrame(animate)
    }
    frame = requestAnimationFrame(animate)
    return () => cancelAnimationFrame(frame)
  }, [index, playing])

  return <canvas ref={ref} role="img" aria-label={works[index].title + '动态雕塑'} />
}
