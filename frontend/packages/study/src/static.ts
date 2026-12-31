// One signal cycle, sampled at 30 Hz. Frame numbers also seed the interference,
// so a paused frame survives resizing and reopening the work index.
export const cycle = 8
const fps = 30
const { abs, max, min, round, sqrt, exp, sin, PI } = Math
const paper = [248, 248, 245]
const clamp = (v: number) => max(0, min(1, v))

function noise(seed: number) {
  let state = seed + 1
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return state / 4294967296
  }
}

// Space seven beats across the loop. Only the rest between beats changes,
// so the peak still advances by one disc per frame.
export const layers = 48
export const pulseRate = 60
const beatsPerCycle = 7
const framesPerCycle = cycle * pulseRate

export function heartbeat(seconds: number, layer: number) {
  const frame = Math.floor(seconds * pulseRate + 1e-6) % framesPerCycle
  const beat = Math.floor((frame * beatsPerCycle) / framesPerCycle)
  const start = Math.ceil((beat * framesPerCycle) / beatsPerCycle)
  const age = frame - start - layer
  if (age === 0) return 1
  if (age === 10) return 0.36
  return 0
}

// Orthographic projection of a stack of tilted discs. A higher disc always
// occludes a lower one. Cache each column's covered interval above each disc.
export function discStack(radius: number, width: number) {
  const diameter = 2 * radius
  const tiltSin = 0.23,
    tiltCos = sqrt(1 - tiltSin * tiltSin)
  const restingRadius = radius / (1.014 + 1 / layers)
  const height = (2 * restingRadius * tiltCos) / layers
  const scanWidth = max(1, height * 0.14)
  const discs = Array.from({ length: layers }, (_, i) => {
    const latitude = (2 * (i + 0.5)) / layers - 1
    return {
      latitude,
      radius: restingRadius * sqrt(1 - latitude * latitude),
      top: radius + restingRadius * tiltCos * latitude - height / 2,
      upper: new Int32Array(width),
      lower: new Int32Array(width),
    }
  })
  const grain = noise(17)
  const texture = Float32Array.from({ length: 4096 }, () => grain() - 0.5)
  const rest = new Uint8ClampedArray(width * diameter * 4)

  function paint(target: Uint8ClampedArray, index: number, pulse: number) {
    const disc = discs[index]
    const size = disc.radius * (1 + 0.015 * pulse)
    const scanIntensity = pulse === 1 ? 0.75 : pulse
    const left = Math.ceil(width / 2 - size - 0.5)
    const end = Math.ceil(width / 2 + size - 0.5)
    const next = pulse === 0 ? discs[index + 1] : undefined
    if (next) {
      next.upper.set(disc.upper)
      next.lower.set(disc.lower)
    }
    for (let col = left; col < end; col++) {
      const offset = col + 0.5 - width / 2
      const depth = sqrt(max(0, size * size - offset * offset))
      const front = disc.top + tiltSin * depth
      const first = max(0, round(disc.top - tiltSin * depth))
      const last = min(diameter, round(front + height))
      const upper = disc.upper[col],
        lower = disc.lower[col]
      if (first >= upper && last <= lower) continue
      if (next) {
        next.upper[col] = min(upper, first)
        next.lower[col] = max(lower, last)
      }

      const x = offset / restingRadius
      const y = (front - radius) / restingRadius
      const z = (tiltCos * depth) / restingRadius - tiltSin * disc.latitude
      const key = clamp(-0.53 * x - 0.71 * y + 0.46 * z)
      const softbox = exp(-7 * (x + 0.44) ** 2 - 16 * (y + 0.56) ** 2)
      const rim = exp(-10 * z * z) * (1.1 + 0.65 * x)
      const light = 4 + 31 * key ** 3 + 47 * softbox + 36 * rim
      const crest = 10 + 66 * key + 52 * rim
      for (let row = first; row < last; row++) {
        if (row >= upper && row < lower) {
          row = lower - 1
          continue
        }
        const d = (row + 0.5 - front) / height
        // Both the highlight and the scan follow this disc's projected front rim.
        const distance = abs(d - 0.12)
        const edge = max(0, 1 - distance * 3.8)
        const core = clamp(0.5 + scanWidth / 2 - distance * height)
        const scan = scanIntensity * (205 * core + 42 * max(0, 1 - distance * 2) ** 2)
        const tone = light * (0.55 + 0.45 * max(0, d)) + crest * edge ** 2 + scan
        const cell = row * width + col
        const value = max(2, tone + texture[cell & 4095] * (4 + light * 0.16))
        const pixel = 4 * cell
        target[pixel] = target[pixel + 1] = value
        target[pixel + 2] = value + 2
        target[pixel + 3] = 255
      }
    }
  }
  discs[0].upper.fill(diameter)
  for (let i = 0; i < layers; i++) {
    paint(rest, i, 0)
  }

  // Pulses only expand the rim. Redraw moving discs from back to front
  // on top of the resting image, preserving the overlap of adjacent discs.
  return (pixels: Uint8ClampedArray, seconds: number) => {
    pixels.set(rest)
    for (let i = layers - 1; i >= 0; i--) {
      const pulse = heartbeat(seconds, i)
      if (pulse > 0) paint(pixels, i, pulse)
    }
  }
}

// Short dropouts have abrupt attacks and longer, uneven recovery tails.
function burst(frame: number, start: number, length: number) {
  const age = (frame - start + cycle * fps) % (cycle * fps)
  return max(0, 1 - age / length) ** 2
}

function signalStrength(frame: number) {
  return max(
    0.62 * burst(frame, 0, 19),
    burst(frame, 54, 27),
    0.55 * burst(frame, 63, 14),
    0.42 * burst(frame, 121, 12),
    burst(frame, 167, 31),
    0.67 * burst(frame, 182, 14),
    0.32 * burst(frame, 215, 9),
  )
}

export function createSignal(radius: number) {
  const diameter = 2 * radius
  const margin = round(0.36 * radius)
  const width = diameter + 2 * margin
  const drawStack = discStack(radius, width)
  const scanline = new Uint8ClampedArray(width * 4)
  const offsets = new Int32Array(diameter)
  const splits = new Int32Array(diameter)
  const damage = new Float32Array(diameter)
  const unit = radius / 260
  const colors = [[4, 5, 9], paper, [255, 42, 66], [0, 226, 248], [103, 61, 253], [183, 255, 83]]

  function render(pixels: Uint8ClampedArray, seconds: number) {
    const frame = Math.floor(seconds * fps + 1e-6) % (cycle * fps)
    const power = signalStrength(frame)
    const tick = Math.floor(frame / 3)
    const random = noise(7391 * tick)
    const snow = noise(7919 * frame)
    offsets.fill(0)
    splits.fill(0)
    damage.fill(0)
    // Bands remain in place for several frames while their displacement decays.
    for (let i = 0; i < 7 + power * 25; i++) {
      const start = round(diameter * (0.065 + 0.87 * random()))
      const strength = (i < 3 ? 1 : random()) * (0.14 + 0.86 * power)
      const rows = max(1, round((1 + random() ** 3 * 28) * unit * (0.55 + power)))
      const shift = (random() > 0.5 ? 1 : -1) * strength * (24 + random() * 49)
      const separation = (random() > 0.5 ? 1 : -1) * strength * (6 + random() * 16)
      const jitter = random() * PI
      for (let row = start; row < min(diameter, start + rows); row++) {
        if (damage[row] > strength) continue
        offsets[row] = round(unit * (shift + sin(row * 2 + jitter) * strength * 3))
        splits[row] = round(unit * separation)
        damage[row] = strength
      }
    }

    // Only resample the scanlines that lost sync. All three channels
    // sample the same pristine frame, so errors never accumulate.
    drawStack(pixels, seconds)
    for (let row = 0; row < diameter; row++) {
      const amount = damage[row]
      if (!amount) continue
      const dx = offsets[row]
      const split = splits[row]
      const left = max(0, margin + dx - abs(split))
      const right = min(width, margin + diameter + dx + abs(split))
      const line = row * width
      const brightness = 1 - amount * 0.48
      scanline.set(pixels.subarray(line * 4, (line + width) * 4))
      pixels.fill(0, line * 4, (line + width) * 4)
      let pos = (line + left) * 4
      for (let col = left; col < right; col++) {
        const idx = (col - dx) * 4
        const g = scanline[idx]
        const r = scanline[idx - 4 * split]
        const b = scanline[idx + 4 * split]
        if (r || g || b) {
          const n = snow()
          const interference = amount * n * n * n * 25
          pixels[pos] = r ? r * brightness + interference : paper[0]
          pixels[pos + 1] = g ? g * brightness + interference : paper[1]
          pixels[pos + 2] = b ? b * brightness + interference + 2 : paper[2]
          pixels[pos + 3] = 255
        }
        pos += 4
      }
    }

    // Clusters of broken scanlines and short bursts of digital snow.
    for (let group = 0; group < 6 + power * 18; group++) {
      const random = noise(213 * (group + 1) + 7673 * tick)
      const row = round(diameter * (0.08 + 0.84 * random()))
      const edge = sqrt(radius ** 2 - (row - radius) ** 2)
      const side = random() > 0.5 ? 1 : -1
      const center = width / 2 + side * edge * (group % 3 === 0 ? random() : 0.96)
      for (let j = 0; j < 3 + power * 10; j++) {
        const y = round(row + (random() - 0.5) * unit * 36)
        const start = round(center + (random() - 0.5) * unit * 136)
        const len = round(unit * (3 + random() ** 3 * (46 + power * 140)))
        const thickness = max(1, round(unit * (0.5 + random() ** 5 * (2 + power * 9))))
        const color = colors[Math.floor(random() * (random() < 0.5 ? 2 : colors.length))]
        const snowy = j % 4 === 0
        for (let k = max(0, y); k < min(y + thickness, diameter); k++) {
          for (let col = max(0, Math.floor(start - len / 2)); col < min(width, start + len / 2); col++) {
            const i = (k * width + col) * 4
            const n = snowy ? snow() : 1
            pixels[i] = snowy ? 255 * n : color[0]
            pixels[i + 1] = snowy ? 255 * n : color[1]
            pixels[i + 2] = snowy ? 255 * n : color[2]
            pixels[i + 3] = 255 * (0.58 + 0.42 * power)
          }
        }
      }
    }
  }
  return { width, height: diameter, render }
}
