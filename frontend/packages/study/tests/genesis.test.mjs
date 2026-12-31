import { test } from 'node:test'
import assert from 'node:assert/strict'
import { drawHand, duration, height, layerWidth, motion, width } from '../src/handRaster.ts'

// Measure the rendered silhouettes along the direction of travel. A relaxed
// finger can cross the vertical centreline without touching the other hand.
function silhouette(side) {
  const pixels = new Uint8ClampedArray(layerWidth * height * 4)
  drawHand(pixels, side)
  const { dx, dy } = motion(0)
  const travel = Math.hypot(dx, dy)
  let nearest = Infinity,
    sumX = 0,
    sumY = 0,
    count = 0
  for (let i = 3; i < pixels.length; i += 4) {
    if (!pixels[i]) continue
    const pixel = (i - 3) / 4
    const x = (pixel % layerWidth) + (side === 1 ? width - layerWidth : 0) - width / 2
    const y = Math.floor(pixel / layerWidth) - height / 2
    nearest = Math.min(nearest, (side * (x * dx + y * dy)) / travel)
    sumX += x
    sumY += y
    count++
  }
  assert.ok(count > 0)
  return { x: sumX / count, y: sumY / count, nearest }
}

test('the hands reach in from the lower left and upper right with a clear gap', () => {
  const lower = silhouette(-1)
  const upper = silhouette(1)
  assert.ok(lower.x < 0 && lower.y > 0)
  assert.ok(upper.x > 0 && upper.y < 0)
  assert.ok(lower.nearest > 0 && upper.nearest > 0)
  assert.ok(lower.nearest + upper.nearest < width * 0.04)
})

test('only one finger reaches inward and three separate fingers curl below each palm', () => {
  for (const side of [-1, 1]) {
    const pixels = new Uint8ClampedArray(layerWidth * height * 4)
    drawHand(pixels, side)
    const origin = side === -1 ? width / 2 : layerWidth - width / 2
    const belowPalm = side === -1 ? 0.15 : 0.03
    const curled = new Set()
    const extended = new Set()
    // Scan across the hanging fingers and vertically through the index.
    // Group by raster dot so the gaps inside the halftone don't count.
    for (let i = 3; i < pixels.length; i += 4) {
      if (!pixels[i]) continue
      const pixel = (i - 3) / 4
      const col = pixel % layerWidth
      const row = Math.floor(pixel / layerWidth)
      const x = (side * (col - origin)) / width
      const y = (row - height / 2) / width
      if (x < 0.18 && Math.abs(y - belowPalm) < 0.002) curled.add(Math.floor(col / 4))
      if (Math.abs(x - 0.04) < 0.002) extended.add(Math.floor(row / 4))
    }
    const spans = (dots) => [...dots].filter((dot) => !dots.has(dot - 1)).length
    assert.equal(spans(extended), 1)
    assert.equal(spans(curled), 3)
  }
})

test('both layers move along the same diagonal and loop continuously', () => {
  const first = motion(0)
  assert.deepEqual(motion(duration), first)
  assert.ok(first.dx > 0 && first.dy < 0)
  assert.equal(Math.hypot(motion(duration / 2).dx, motion(duration / 2).dy), 0)
  let previous = Infinity
  for (let frame = 0; frame <= duration * 30; frame++) {
    const { dx, dy } = motion(frame / 30)
    assert.ok(dx >= 0 && dy <= 0)
    assert.ok(Math.abs(dx * first.dy - dy * first.dx) < 1e-8)
    const distance = Math.hypot(dx, dy)
    assert.ok(frame <= duration * 15 ? distance <= previous : distance >= previous)
    previous = distance
  }
})
