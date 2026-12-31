type Point = [number, number]
const { sin, cos, PI } = Math
const tau = 2 * PI
export const defaultTilt = 53
const roll = (8 * PI) / 180
const focalLength = 1980

// y increases towards the viewer. Project each point after turning its layer
// in the plane of the dial. The camera and the point of contact stay fixed.
export function camera(degrees: number) {
  const tilt = (degrees * PI) / 180
  const c = cos(tilt)
  const s = sin(tilt)
  return (x: number, y: number, elevation = 0): Point => {
    const depth = y * s + elevation * c
    const scale = focalLength / (focalLength - depth)
    const v = y * c - elevation * s
    return [(x * cos(roll) - v * sin(roll)) * scale, (x * sin(roll) + v * cos(roll)) * scale]
  }
}

function arc(x: number, y: number, r: number, start = 0, end = tau): Point[] {
  return Array.from({ length: 25 }, (_, i) => {
    const a = start + ((end - start) * i) / 24
    return [x + r * cos(a), y + r * sin(a)]
  })
}

// The twelve signs are constructed from strokes, independent of symbol fonts.
const signs: Point[][][] = [
  [[[-5, 4], ...arc(-5, -3, 5, PI * 0.6, 2 * PI), [0, 12], [0, -3], ...arc(5, -3, 5, PI, 2.4 * PI)]],
  [
    arc(0, 4, 7),
    [
      [-11, -10],
      [-7, -5],
      [0, -3],
      [7, -5],
      [11, -10],
    ],
  ],
  [
    [
      [-10, -10],
      [-6, -8],
      [6, -8],
      [10, -10],
    ],
    [
      [-10, 10],
      [-6, 8],
      [6, 8],
      [10, 10],
    ],
    [
      [-5, -8],
      [-5, 8],
    ],
    [
      [5, -8],
      [5, 8],
    ],
  ],
  [
    arc(-6, -2, 4),
    arc(6, 2, 4),
    [
      [-10, -2],
      [-9, -5],
      [-4, -8],
      [3, -9],
      [10, -7],
    ],
    [
      [10, 2],
      [9, 5],
      [4, 8],
      [-3, 9],
      [-10, 7],
    ],
  ],
  [arc(-6, 4, 4), [[-3, 1], [-5, -4], ...arc(1, -5, 6, PI, 2.1 * PI), [4, 5], [4, 8], [7, 10], [11, 7]]],
  [
    [
      [-11, -8],
      [-9, -5],
      [-9, 5],
      [-9, -5],
      [-6, -8],
      [-3, -5],
      [-3, 5],
      [-3, -5],
      [0, -8],
      [3, -5],
      [3, 4],
      [6, 9],
      [11, 11],
    ],
    [
      [3, -2],
      [7, -6],
      [10, -3],
      [9, 2],
      [5, 7],
      [-1, 11],
    ],
  ],
  [
    [[-12, 4], [-5, 4], ...arc(0, -3, 6, PI * 0.72, PI * 2.28), [5, 4], [12, 4]],
    [
      [-12, 9],
      [12, 9],
    ],
  ],
  [
    [
      [-12, -9],
      [-10, -5],
      [-10, 6],
      [-10, -5],
      [-7, -8],
      [-4, -5],
      [-4, 6],
      [-4, -5],
      [-1, -8],
      [2, -5],
      [2, 6],
      [5, 9],
      [10, 8],
      [13, 4],
    ],
    [
      [8, 4],
      [13, 4],
      [13, 9],
    ],
  ],
  [
    [
      [-9, 10],
      [10, -9],
      [0, -9],
    ],
    [
      [10, -9],
      [10, 1],
    ],
    [
      [-9, -2],
      [2, 9],
    ],
  ],
  [
    [
      [-13, -7],
      [-10, -9],
      [-6, -4],
      [-6, 7],
      [-6, -4],
      [-2, -9],
      [1, -5],
      [1, 3],
      [4, 8],
      ...arc(7, 4, 4, PI * 0.8, -PI * 1.35),
    ],
    [
      [3, 4],
      [0, 9],
      [-5, 12],
    ],
  ],
  [
    [
      [-12, -1],
      [-6, -6],
      [-3, -1],
      [3, -6],
      [6, -1],
      [12, -6],
    ],
    [
      [-12, 7],
      [-6, 2],
      [-3, 7],
      [3, 2],
      [6, 7],
      [12, 2],
    ],
  ],
  [
    arc(-19, 0, 16, -0.72, 0.72),
    arc(19, 0, 16, PI - 0.72, PI + 0.72),
    [
      [-10, 0],
      [10, 0],
    ],
  ],
]

// Invented letterforms on a 16 by 20 grid. Each pair of numbers is a vertex.
// The detached marks and angular top strokes are decorative, with no text encoding.
// prettier-ignore
const glyphs = [
  [[-7,-10, -5,-7, 6,-7, 5,7, 8,9], [-6,1, -6,9], [-1,-3, 1,0]],
  [[-7,-9, 6,8], [-6,8, -4,3, 0,0], [2,-4, 5,-9, 7,-7]],
  [[-8,-9, -6,-7, 5,-7, 5,6, 8,8, -6,8], [-5,-1, -2,0]],
  [[-8,-6, -4,-8, 6,-8, 3,-1, 5,8, 1,9], [-6,1, -2,4]],
  [[-8,-8, -5,-6, -3,7, 2,7, 7,3, 7,-8], [-3,2, 1,-1, 0,-8]],
  [[-6,-12, -5,-6, 6,-6, 5,1, -2,7, -2,10], [4,8, 6,9]],
  [[-6,-10, -5,-7, 6,-7, 4,-4, 4,10], [-4,-1, -5,5, -7,7]],
  [[-7,-7, -3,-9, 6,-7, 5,7, -6,8, -5,0, -2,-2, 0,1]],
  [[-7,-10, -5,-6, -3,5, -8,9], [-2,5, 5,2, 7,-8, 4,-6]],
  [[-7,-8, 6,-8, 5,0, 0,3, 3,9], [-7,0, -6,8]],
  [[-7,-9, -5,-7, 6,-7, 6,7, 2,9], [-4,-6, -3,6, -8,7]],
  [[-7,-8, -4,-7, 2,7, 7,8], [7,-9, 4,-5, 1,2], [-6,6, -4,8]],
]
const inscription = [5, 3, 8, 1, 7, 0, 9, 6, 11, 2, 10, 1, 4, 8, 5, 2, 6, 0, 7, 4]

export const dialScale = 0.92
export const discRadius = 108
export const pivotY = 412
export const orbitRadius = 525
export function discCentres(tilt: number) {
  // Move the two satellite dials inwards as the projected main dial flattens.
  return {
    sun: [456, -250 + (tilt - defaultTilt) * 3.2] as Point,
    moon: [-470, 332 - (tilt - defaultTilt) * 4.2] as Point,
  }
}

const gold = '#ecaa58'
const light = '#ffdc97'
const bright = '#fff2bf'
const bronze = '#a9632c'

export const dialWidth = 1240
export const dialHeight = 952

export function drawDial(ctx: CanvasRenderingContext2D, progress: number, degrees = defaultTilt) {
  const cameraPoint = camera(degrees)
  function project(x: number, y: number, elevation = 0): Point {
    const [u, v] = cameraPoint(x, y, elevation)
    return [u * dialScale, v * dialScale]
  }
  function polar(radius: number, angle: number, elevation = 0) {
    return project(radius * cos(angle), radius * sin(angle), elevation)
  }
  const phase = (progress % 1) * tau
  const scale = ctx.canvas.width / dialWidth
  const pen = ctx.canvas.clientWidth < 600 ? 1.45 : 1
  // Raise the pivot to give the near rim room to expand towards the camera.
  ctx.setTransform(scale, 0, 0, scale, ctx.canvas.width / 2, pivotY * scale)
  ctx.clearRect(-dialWidth / 2, -pivotY, dialWidth, dialHeight)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'

  function path(points: Point[], color: string, alpha: number, weight = 1) {
    ctx.beginPath()
    ctx.moveTo(...points[0])
    for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i])
    ctx.globalAlpha = alpha
    if (weight === 0) {
      ctx.fillStyle = color
      ctx.fill()
    } else {
      ctx.lineWidth = weight * pen
      ctx.strokeStyle = color
      ctx.stroke()
    }
  }

  function ring(
    radius: number,
    alpha: number,
    weight = 1,
    elevation = 0,
    color = gold,
    start = 0,
    length = tau,
  ) {
    const n = Math.max(12, Math.ceil((radius * length) / 10))
    const points: Point[] = []
    for (let i = 0; i <= n; i++) points.push(polar(radius, start + (length * i) / n, elevation))
    path(points, color, alpha, weight)
  }

  function glow([x, y]: Point, size: number, alpha: number, cool = false) {
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, size)
    gradient.addColorStop(0, cool ? '#eff9ff' : '#ffd386')
    gradient.addColorStop(0.14, cool ? '#76b6ff' : '#f88b30')
    gradient.addColorStop(0.5, cool ? '#5286ff18' : '#ea6a180e')
    gradient.addColorStop(1, cool ? '#123ace00' : '#d96b1000')
    ctx.fillStyle = gradient
    ctx.globalAlpha = alpha
    ctx.fillRect(x - size, y - size, 2 * size, 2 * size)
  }

  function star(p: Point, size: number, alpha = 1, cool = false) {
    const [x, y] = p
    const w = size * 0.14
    if (size > 5) glow(p, size * 3.3, 0.66 * alpha, cool)
    path(
      [
        [x - size, y],
        [x - w, y - w],
        [x, y - size * 1.42],
        [x + w, y - w],
        [x + size, y],
        [x + w, y + w],
        [x, y + size * 1.42],
        [x - w, y + w],
      ],
      cool ? '#effaff' : bright,
      alpha,
      0,
    )
  }

  // A fixed distribution keeps the dust from jumping when the timeline is scrubbed.
  for (let i = 0; i < 440; i++) {
    const a = i * 2.39996323
    const size = i % 17 === 0 ? 3.8 : 1 + (i % 5) * 0.29
    const radius = 554 * Math.sqrt((i + 1) / 440)
    const pos = polar(radius, a, 37 + 72 * sin(i * 73))
    star(pos, size, 0.42 + 0.32 * cos(phase + i * 7))
  }

  // Lower plate, visible along the near edge.
  ring(473, 0.69, 1.25, -17, bronze, 0, PI)
  ring(473, 0.68, 1, -12, gold, 0, PI)
  for (let i = 0; i <= 90; i++) {
    const a = (i * tau) / 180
    path([polar(473, a, -17), polar(473, a)], bronze, i % 5 === 0 ? 0.56 : 0.23, i % 5 === 0 ? 2 : 1)
  }
  ring(474, 0.045, 34)
  ring(474, 0.18, 9)
  ring(403, 0.06, 40)
  ring(363, 0.11, 11)
  ring(476, 0.95, 1.55, 0, light)
  ring(470, 0.77)
  ring(444, 0.68, 1.4)
  ring(438, 0.45)

  // Moving graduations and the twelve houses.
  for (let i = 0; i < 360; i++) {
    const a = (i * tau) / 360 + phase / 6
    const major = i % 5 === 0
    path(
      [polar(467, a), polar(major ? 447 : 457, a)],
      major ? light : gold,
      major ? 0.93 : 0.63,
      major ? 1.9 : 1,
    )
  }
  for (let i = 0; i < 12; i++) {
    const a = (i * tau) / 12 + phase
    const divider = a - PI / 12
    const position = (x: number, y: number) =>
      project((402 - y) * cos(a) - x * sin(a), (402 - y) * sin(a) + x * cos(a))
    path([polar(369, divider), polar(438, divider)], gold, 0.56)
    path(
      [
        polar(373, divider),
        polar(401, divider - 0.013),
        polar(433, divider),
        polar(401, divider + 0.013),
        polar(373, divider),
      ],
      light,
      0.78,
      1.2,
    )
    for (const line of signs[i]) {
      path(
        line.map(([x, y]) => position(x * 1.85, y * 1.85)),
        light,
        0.98,
        3.1,
      )
    }
    for (const side of [-1, 1]) {
      const b = a + side * 0.15
      star(polar(401, b), 3.1, 0.9)
      ring(401, 0.53, 0.9, 0, gold, b + (side > 0 ? 0.018 : -0.073), 0.055)
    }
    ring(433, 0.7, 1.6, 0, light, a - 0.105, 0.21)
  }
  // Five letters per house, proceeding right to left. The pattern repeats
  // every four houses, so a third of a turn returns to the opening frame.
  ring(368, 0.75, 1.4)
  ring(361, 0.9, 1, 0, light)
  ring(322, 0.8, 1.25)
  ring(316, 0.55)
  const step = tau / 72
  for (let i = 0; i < 72; i++) {
    const a = -phase / 3 - step * i
    if (i % 6 === 0) {
      path(
        [polar(353, a), polar(342, a + 0.014), polar(331, a), polar(342, a - 0.014), polar(353, a)],
        light,
        0.96,
        1.8,
      )
      continue
    }
    const index = (i - 1 - Math.floor(i / 6)) % inscription.length
    for (const stroke of glyphs[inscription[index]]) {
      const line: Point[] = []
      for (let j = 0; j < stroke.length; j += 2) {
        line.push(polar(342 - stroke[j + 1] * 1.23, a + stroke[j] * 0.0036))
      }
      path(line, light, 0.94, 2.55)
    }
  }
  // Counter-rotating compass rose. The alternating facets repeat every 90°.
  const turn = -phase / 4
  for (let i = 0; i < 8; i++) {
    const a = turn + (i * PI) / 4
    const tip = polar(i % 2 === 0 ? 306 : 259, a)
    const inside = polar(68, a)
    path([tip, polar(105, a - 0.24), inside], gold, 0.34, 0)
    path([tip, polar(105, a + 0.24), inside], bronze, 0.23, 0)
    path([inside, polar(105, a - 0.24), tip, polar(105, a + 0.24), inside], light, 0.86, 1.5)
    path([inside, tip], gold, 0.85, 1.2)
    path([inside, tip], gold, 0.12, 7)
    path([polar(301, a), polar(301, a + (3 * PI) / 4)], gold, 0.64, 1.4)
    path([polar(287, a), polar(287, a + (3 * PI) / 4)], gold, 0.46)
    const node = polar(283, a + PI / 8)
    path(
      [
        polar(304, a + PI / 8),
        polar(283, a + PI / 8 - 0.04),
        polar(262, a + PI / 8),
        polar(283, a + PI / 8 + 0.04),
        polar(304, a + PI / 8),
      ],
      gold,
      0.83,
      1.4,
    )
    star(node, 4)
    star(tip, i % 2 === 0 ? 10 : 5)
  }
  ring(207, 0.56)
  ring(196, 0.33)
  ring(115, 0.78, 1.5)
  ring(109, 0.65)
  ring(65, 0.95, 1, 0, light)
  for (let i = 0; i < 48; i++) {
    const a = (i * tau) / 48 + phase / 2
    path([polar(100, a), polar(i % 4 === 0 ? 71 : 88, a)], light, 0.9, i % 4 === 0 ? 2 : 1)
  }

  // Orbiting lights are billboards. Their centres follow the tilted plane.
  ring(orbitRadius, 0.46, 0.9, 13)
  for (let i = 0; i < 6; i++) {
    const a = (i * PI) / 3 - phase / 3
    ring(orbitRadius, 0.91, 1.5, 13, light, a, 0.16)
    star(polar(orbitRadius, a, 13), 9 + 3 * sin(a))
    const b = (i * PI) / 3 + phase / 2
    const point = polar(235, b, 5)
    ring(235, 0.66, 1, 5, gold, b - 0.36, 0.36)
    star(point, 6)
  }
  ring(42, 0.9, 1.3, 0, light)
  for (let i = 0; i < 16; i++) {
    const a = (i * PI) / 8 + phase / 2
    path([polar(39, a - 0.09), polar(i % 2 === 0 ? 62 : 51, a), polar(39, a + 0.09)], light, 0.92, 1.4)
  }
  glow([0, 0], 190, 0.5)
  star([0, 0], 21 + 3 * cos(phase))

  function satellite(body: 'sun' | 'moon', centre: Point) {
    const solar = body === 'sun'
    const [cx, cy] = centre
    const metal = solar ? gold : '#8db9e6'
    const highlight = solar ? bright : '#e2f5ff'
    const shade = solar ? '#321907' : '#0c192e'
    const spin = solar ? phase : -phase * 2
    const slant = solar ? -0.16 : 0.16
    const flat = cos((degrees * PI) / 720)
    function at(x: number, y: number): Point {
      return [cx + x * cos(slant) - y * flat * sin(slant), cy + x * sin(slant) + y * flat * cos(slant)]
    }
    const point = (radius: number, a: number) => at(radius * cos(a), radius * sin(a))
    function rim(radius: number, color: string, alpha: number, weight: number) {
      path(
        Array.from({ length: 97 }, (_, i) => point(radius, (i * tau) / 96)),
        color,
        alpha,
        weight,
      )
    }

    // Each disc is tethered to two points on the outer orbit.
    const anchor = solar ? -PI / 4 : (3 * PI) / 4
    for (const side of [-1, 1]) {
      const from = polar(orbitRadius, anchor + side * 0.2, 13)
      path([from, centre], metal, 0.62, 1.15)
      star(from, 4, 1, !solar)
    }
    rim(discRadius, shade, 1, 0)
    rim(discRadius, metal, 0.16, 8)
    rim(discRadius, highlight, 0.92, 1.6)
    rim(102, metal, 0.85, 1)
    rim(84, metal, 0.9, 1.5)
    rim(79, metal, 0.48, 1)
    for (let i = 0; i < 72; i++) {
      const a = (i * tau) / 72 + spin
      if (i % 6 === 0) {
        path(
          [point(101, a), point(93, a - 0.05), point(85, a), point(93, a + 0.05), point(101, a)],
          highlight,
          0.94,
          1.5,
        )
      } else {
        path([point(99, a), point(i % 3 === 0 ? 87 : 92, a)], metal, 0.8, 1.35)
      }
    }
    for (let i = 0; i < 4; i++) {
      const a = (i * PI) / 2 + spin
      star(point(discRadius, a), 6, 1, !solar)
    }

    if (solar) {
      glow(centre, 154, 0.64)
      for (let i = 0; i < 16; i++) {
        const a = (i * PI) / 8 - phase / 4
        const tip = point(i % 2 === 0 ? 72 : 55, a)
        const left = point(33, a - 0.135)
        const right = point(33, a + 0.135)
        path([left, tip, point(33, a)], light, 0.9, 0)
        path([left, tip, right], bright, 0.98, 1.45)
      }
      rim(31, bright, 1, 1.6)
      rim(26, '#ffbf4e', 1, 0)
      rim(22, '#ffdf88', 1, 0)
      rim(18, '#fff1b0', 1, 0)
      star(centre, 12)
    } else {
      glow(centre, 136, 0.26, true)
      rim(68, metal, 0.38, 1)
      for (let i = 0; i < 8; i++) {
        const a = (i * PI) / 4 + phase / 2
        star(point(68, a), i % 2 === 0 ? 4 : 2, 0.9)
      }
      // The two circle arcs share both endpoints, leaving a clean crescent.
      const radius = 49,
        cut = 45,
        offset = 22
      const cross = (radius * radius - cut * cut + offset * offset) / (2 * offset)
      const outer = Math.acos(cross / radius)
      const inner = Math.acos((cross - offset) / cut)
      const angle = -0.38 + 0.15 * sin(phase)
      const crescent = [
        ...arc(0, 0, radius, outer, tau - outer),
        ...arc(offset, 0, cut, tau - inner, inner),
      ].map(([x, y]) => at(x * cos(angle) - y * sin(angle), x * sin(angle) + y * cos(angle)))
      path(crescent, metal, 1, 0)
      path(crescent, highlight, 1, 2.1)
      star(at(16, -10), 12, 1, true)
      star(at(32, 12), 5)
      star(at(-2, 21), 4)
    }
  }

  const centres = discCentres(degrees)
  satellite('sun', centres.sun)
  satellite('moon', centres.moon)
  ctx.globalAlpha = 1
}
