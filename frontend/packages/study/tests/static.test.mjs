import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSignal, cycle, discStack, heartbeat, layers, pulseRate } from '../src/static.ts'

test('seven evenly spaced beats cross the stack one disc per frame, each with a weaker echo', () => {
  const starts = []
  const frames = cycle * pulseRate
  for (let tick = 0; tick < frames; tick++) {
    const amplitudes = Array.from({ length: layers }, (_, layer) => heartbeat(tick / pulseRate, layer))
    if (amplitudes[0] === 1) starts.push(tick)
    const age = tick - starts.at(-1)
    const peaks = amplitudes.flatMap((value, layer) => (value === 1 ? [layer] : []))
    const echoes = amplitudes.flatMap((value, layer) => (value > 0 && value < 1 ? [layer] : []))
    assert.deepEqual(peaks, age < layers ? [age] : [])
    assert.deepEqual(echoes, age >= 10 && age < layers + 10 ? [age - 10] : [])
    if (echoes.length) assert.equal(amplitudes[echoes[0]], 0.36)
  }
  assert.equal(starts.length, 7)
  assert.equal(starts[0], 0)
  starts.forEach((start, i) => assert.ok(Math.abs((starts[i + 1] ?? frames) - start - frames / 7) < 1))
})

test('a heartbeat moves each equatorial rim by at most four pixels on a 500px sphere', () => {
  const width = 680
  const draw = discStack(250, width)
  const frame = new Uint8ClampedArray(width * 500 * 4)
  const rest = frame.slice()
  draw(rest, 59 / pulseRate)
  const span = (data, y) => {
    let count = 0
    for (let x = 0; x < width; x++) if (data[4 * (y * width + x) + 3]) count++
    return count
  }
  const middle = Array.from({ length: 100 }, (_, i) => span(rest, 200 + i))
  for (let tick = 0; tick < pulseRate; tick++) {
    draw(frame, tick / pulseRate)
    const changes = middle.map((size, i) => span(frame, 200 + i) - size)
    assert.ok(Math.max(...changes) <= 8)
    if (tick === layers / 2) assert.ok(Math.max(...changes) >= 6)
    if (tick === layers + 9) assert.notDeepEqual(frame, rest)
    if (tick >= layers + 10) assert.deepEqual(frame, rest)
  }
})

test('the scan follows the curved moving rim and echoes on the same layer', () => {
  const width = 680
  const draw = discStack(250, width)
  const frame = new Uint8ClampedArray(width * 500 * 4)
  const rest = frame.slice()
  draw(rest, 59 / pulseRate)
  function brightest(tick, x) {
    draw(frame, tick / pulseRate)
    let y = 0,
      gain = 0
    for (let row = 260; row < 330; row++) {
      const i = 4 * (row * width + x)
      const delta = frame[i] - rest[i]
      if (delta > gain) {
        gain = delta
        y = row
      }
    }
    return { y, gain }
  }
  const middle = brightest(24, 340)
  const left = brightest(24, 150)
  const right = brightest(24, 529)
  assert.ok(middle.gain > 120 && middle.gain < 210 && middle.y - left.y > 15)
  assert.ok(Math.abs(left.y - right.y) <= 1)
  assert.ok(brightest(25, 340).y > middle.y)
  const echo = brightest(34, 340)
  assert.ok(Math.abs(echo.y - middle.y) <= 1 && echo.gain < middle.gain)
  assert.equal(brightest(60, 340).gain, 0)
})

test('signal frames depend on time alone and repeat after one cycle', () => {
  const sphere = createSignal(100)
  const frame = new Uint8ClampedArray(sphere.width * sphere.height * 4)
  sphere.render(frame, 0)
  const first = frame.slice()
  sphere.render(frame, 1)
  assert.notDeepEqual(frame, first)
  sphere.render(frame, cycle)
  assert.deepEqual(frame, first)
  sphere.render(frame, 1.8)
  const burst = frame.slice()
  sphere.render(frame, 4)
  sphere.render(frame, 1.8)
  assert.deepEqual(frame, burst)
})

test('signal loss splits the edges into color channels while preserving a dark sphere', () => {
  for (const radius of [30, 250]) {
    const sphere = createSignal(radius)
    const frame = new Uint8ClampedArray(sphere.width * sphere.height * 4)
    function sample(time) {
      sphere.render(frame, time)
      let color = 0
      let dark = 0
      for (let i = 0; i < frame.length; i += 4) {
        if (!frame[i + 3]) continue
        if (Math.abs(frame[i] - frame[i + 1]) > 80) color++
        if (Math.max(frame[i], frame[i + 1], frame[i + 2]) < 64) dark++
      }
      assert.ok(dark > 0.65 * Math.PI * radius ** 2)
      return color
    }
    const quiet = sample(1)
    assert.ok(sample(1.8) > quiet * 2)
    assert.ok(sample(0) > 0)
  }
})
