import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  camera,
  defaultTilt,
  dialWidth,
  dialHeight,
  dialScale,
  discCentres,
  discRadius,
  orbitRadius,
  pivotY,
} from '../src/astrolabe.ts'

test('the near rim projects larger than the far rim across the tilt range', () => {
  for (const degrees of [42, defaultTilt, 68]) {
    const project = camera(degrees)
    const near = Math.hypot(...project(0, 476))
    const far = Math.hypot(...project(0, -476))
    const side = Math.hypot(...project(476, 0))
    assert.ok(near > far)
    assert.ok(near + far < 2 * side)
    assert.equal(Math.hypot(...project(0, 0)), 0)
  }
})

test('increasing the angle foreshortens the dial without changing its lateral radius', () => {
  const low = camera(42)
  const high = camera(68)
  assert.deepEqual(low(476, 0), high(476, 0))
  assert.ok(Math.hypot(...low(0, 476)) > Math.hypot(...high(0, 476)))
})

test('the solar and lunar discs stay inside the frame and clear the orbiting lights', () => {
  const margin = discRadius + 12
  for (let angle = 42; angle <= 68; angle++) {
    const project = camera(angle)
    const { sun, moon } = discCentres(angle)
    assert.ok(sun[0] > 0 && sun[1] < 0 && moon[0] < 0 && moon[1] > 0)
    for (const [x, y] of [sun, moon]) {
      assert.ok(Math.abs(x) + margin < dialWidth / 2)
      assert.ok(pivotY + y - margin > 0 && pivotY + y + margin < dialHeight)
      for (let degree = 0; degree < 360; degree++) {
        const a = (degree * Math.PI) / 180
        const [u, v] = project(orbitRadius * Math.cos(a), orbitRadius * Math.sin(a), 13)
        assert.ok(Math.hypot(x - u * dialScale, y - v * dialScale) > margin)
      }
    }
  }
})
