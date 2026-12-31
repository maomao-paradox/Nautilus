const angle = (-24 * Math.PI) / 180
const cos = Math.cos(angle)
const sin = Math.sin(angle)
export type Side = -1 | 1
export const duration = 12

export function motion(seconds: number) {
  const t = (seconds / duration) * 2 * Math.PI
  const reach = 0.5 - 0.5 * Math.cos(t)
  const spark = reach ** 6
  // The only hand animation is travel along the diagonal. The raster
  // and the distance between any two joints stay fixed for the whole loop.
  const travel = 68 * (1 - reach) * unit
  return { reach, spark, dx: travel * cos, dy: travel * sin }
}

// Coordinates are relative to the spark. Positive x points outwards on
// either side, positive y down. Four entries give a quadratic control point
// followed by the end of the arc. A tone of zero cuts through earlier ink.
type Point = [x: number, y: number]
type Arc = [cx: number, cy: number, x: number, y: number]
type Shape = [tone: number, start: Point, ...segments: (Point | Arc)[]]
const ivory = 100,
  light = 80,
  shade = 56,
  shadow = 38,
  cut = 0

// prettier-ignore
const adam: Shape[] = [
  // Little finger
  [shade, [297,196], [221,230], [220,278], [245,310], [258,320,263,306], [247,271], [254,239], [282,206]],
  [light, [259,216], [221,230], [220,278], [245,310], [251,315,255,313], [231,279], [240,238]],
  // Ring finger
  [light, [244,140], [164,210], [151,278], [174,328], [191,343,194,325], [181,275], [200,231], [271,191]],
  [shade, [241,165], [177,219], [163,276], [185,345,194,325], [181,275], [200,231], [271,191]],
  // Middle finger
  [ivory, [205,84], [114,181], [89,249], [92,308], [103,327,112,308], [120,251], [143,198], [223,141]],
  [light, [217,120], [125,188], [102,249], [104,325,112,308], [120,251], [143,198], [223,141]],
  // Silhouette from forearm to index, returning under the palm
  [ivory, [990,347], [461,168], [443,162,427,147], [345,70], [325,51,299,53],
    [224,65], [120,40], [34,1], [20,-5,16,5], [11,15,28,23],
    [108,69], [173,91], [199,98,180,117], [156,142],
    [215,147], [311,221], [396,259], [421,270,442,290], [990,763]],
  // Large uninterrupted planes along the arm
  [light, [990,428], [442,175], [311,73], [224,65], [120,40], [34,1],
    [109,54], [183,83], [221,98,177,133], [215,147], [311,221], [396,259], [421,270,442,290], [990,763]],
  [shade, [990,523], [432,216], [228,122], [143,198], [206,158], [224,173], [311,221], [396,259], [421,270,442,290], [990,763]],
  [shadow, [990,678], [399,243], [292,194], [311,221], [396,259], [421,270,442,290], [990,763]],
  [ivory, [786,449], [421,191], [574,280]],
  // Separation of the near thumb and a single curved nail
  [cut, [366,164], [313,124,253,151], [197,209], [177,234,200,244], [216,248,237,226], [282,196], [342,205]],
  [ivory, [401,191], [316,125,257,156], [201,212], [183,235,205,239], [216,240,232,222], [281,183], [345,200]],
  [light, [405,206], [325,154], [280,170], [210,238], [220,237,232,222], [281,190], [344,208]],
  [ivory, [208,232], [211,218,224,210], [229,215], [221,229,208,232]],
]

// prettier-ignore
const creator: Shape[] = [
  // Little, ring and middle fingers. Each has its own angle of flexion.
  [shade, [343,-44], [259,7], [263,55], [302,81], [319,86,317,71], [287,43], [290,19], [313,-23]],
  [light, [278,-9], [259,7], [263,55], [302,81], [310,84,314,80], [272,50]],
  [light, [276,-70], [187,20], [192,76], [229,115], [250,128,250,111], [221,66], [222,38], [311,-26]],
  [shade, [269,-38], [202,27], [206,71], [239,123,248,118], [250,111], [221,66], [222,38], [311,-26]],
  [ivory, [226,-105], [124,-1], [117,69], [141,128], [145,137,153,134], [162,132,159,120], [146,67], [157,16], [240,-61]],
  [light, [221,-83], [137,6], [131,68], [145,139,153,134], [162,132,159,120], [146,67], [157,16], [240,-61]],
  // Forearm, palm and long index
  [ivory, [990,-797], [481,-235], [453,-205,421,-201], [238,-177],
    [214,-174,194,-160], [104,-92], [22,-23], [9,-12,19,-5], [25,1,40,-10],
    [119,-68], [182,-97], [216,-108,198,-78], [170,-43], [250,-32], [312,-9],
    [436,-95], [468,-119,512,-136], [990,-322]],
  [light, [990,-683], [461,-194], [235,-156], [109,-82], [40,-10], [119,-68], [182,-97],
    [216,-108,198,-78], [170,-43], [250,-32], [312,-9], [436,-95], [468,-119,512,-136], [990,-322]],
  [shade, [990,-557], [455,-160], [213,-83], [157,16], [250,-39], [312,-9],
    [436,-95], [468,-119,512,-136], [990,-322]],
  [shadow, [990,-440], [437,-115], [265,-49], [250,-32], [312,-9], [436,-95], [468,-119,512,-136], [990,-322]],
  [ivory, [414,-157], [533,-236], [818,-504]],
  // Thumb
  [cut, [427,-172], [357,-171,291,-121], [228,-48], [209,-9], [198,18,224,16], [243,12,265,-23], [301,-60], [398,-93]],
  [ivory, [437,-171], [346,-160,296,-117], [233,-45], [214,-6], [205,18,229,10], [240,6,258,-26], [304,-68], [398,-93]],
  [light, [443,-162], [314,-104], [223,11], [240,7,258,-26], [304,-68], [398,-94]],
  [ivory, [224,3], [225,-11,236,-23], [242,-19], [235,0,224,3]],
]

const pitch = 3.4
const rasterSize = 4
const unit = rasterSize / pitch
export const width = 560 * rasterSize
export const height = 400 * rasterSize
export const layerWidth = width / 2 + 28 * rasterSize

// Flatten just the short quadratic arcs. Straight edges remain single segments.
function outline(start: Point, segments: (Point | Arc)[]) {
  const points = [start]
  for (const segment of segments) {
    if (segment.length === 2) {
      points.push(segment)
      continue
    }
    const [x, y] = points[points.length - 1]
    const [cx, cy, ex, ey] = segment
    // The midpoint error of each chord scales with the inverse square of the step count.
    const steps = Math.max(1, Math.ceil(Math.sqrt(unit * Math.hypot(x - 2 * cx + ex, y - 2 * cy + ey))))
    for (let i = 1; i <= steps; i++) {
      const t = i / steps,
        s = 1 - t
      points.push([s * s * x + 2 * s * t * cx + t * t * ex, s * s * y + 2 * s * t * cy + t * t * ey])
    }
  }
  return points
}

// Rasterize at pixel resolution so the halftone never rounds off a straight edge.
function rasterize(side: Side, origin: number) {
  const field = new Uint8Array(layerWidth * height)
  const crossings: number[] = []
  for (const [tone, start, ...segments] of side < 0 ? adam : creator) {
    const points = outline(start, segments)
    const ys = points.map((p) => p[1])
    const first = Math.max(0, Math.floor(height / 2 + unit * Math.min(...ys)))
    const end = Math.min(height, Math.ceil(height / 2 + unit * Math.max(...ys)))
    for (let row = first; row < end; row++) {
      const y = (row + 0.5 - height / 2) / unit
      crossings.length = 0
      let [x0, y0] = points[points.length - 1]
      for (const [x1, y1] of points) {
        if (y0 > y !== y1 > y) {
          const x = x0 + ((y - y0) * (x1 - x0)) / (y1 - y0)
          crossings.push(Math.round(origin + side * x * unit))
        }
        x0 = x1
        y0 = y1
      }
      crossings.sort((a, b) => a - b)
      const offset = row * layerWidth
      for (let i = 0; i < crossings.length; i += 2) {
        const left = Math.max(0, crossings[i]),
          right = Math.min(layerWidth, crossings[i + 1])
        if (right > left) field.fill(tone, offset + left, offset + right)
      }
    }
  }
  return field
}

export function drawHand(pixels: Uint8ClampedArray, side: Side) {
  const origin = side === -1 ? width / 2 : layerWidth - width / 2
  const field = rasterize(side, origin)
  const dots = Array.from({ length: rasterSize }, (_, j) =>
    Array.from(
      { length: rasterSize },
      (_, i) => Math.hypot(i + 0.5 - rasterSize / 2, j + 0.5 - rasterSize / 2) / rasterSize,
    ),
  )
  for (let row = 0; row < height; row++) {
    const y = (row + 0.5 - height / 2) / unit
    const radii = dots[row % rasterSize]
    for (let col = 0; col < layerWidth; col++) {
      const cell = row * layerWidth + col
      if (!field[cell]) continue
      const x = (col + 0.5 - origin) / unit
      const fade = Math.max(0, (Math.abs(x) - 480) / 435)
      const brightness = Math.max(0, field[cell] / 100 - fade * fade)
      const glow = 0.76 * Math.exp(-(x * x + y * y) / 5600)
      const radius = 0.115 + 0.56 * brightness
      const ink = Math.min(1, Math.max(0, (radius - radii[col % rasterSize]) * 5 + 0.35))
      const pixel = cell * 4
      pixels[pixel] = 242 + glow * 46
      pixels[pixel + 1] = 240 - glow * 79
      pixels[pixel + 2] = 231 - glow * 168
      pixels[pixel + 3] = 255 * ink * Math.min(1, brightness * 1.45)
    }
  }
}
