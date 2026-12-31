import { createSignal, pulseRate } from './static'

const { sin, cos, PI } = Math
const tau = PI * 2

const loops = [
  {
    name: 'Flux',
    count: 168, tilt: 0.87, angle: -0.55, a: 146, b: 74,
    profile: (t: number, phase: number) => ({
      twist: 1.5 * t + 0.7 + phase, r: 202, h: 36 * sin(t * 2 + phase),
    }),
    title: '流变',
    description: '薄如纸张的切片沿环形轨迹旋转，在光影之间勾勒出流动的轮廓。',
    palette: ['#630d05', '#911000', '#fa390e', '#ff5b23', '#ffad72'],
  },
  {
    name: 'Tide',
    count: 136, tilt: 1.05, angle: 0.32, a: 113, b: 52,
    profile: (t: number, phase: number) => ({
      twist: t + 0.3 + phase, r: 202, h: 94 * sin(t * 3 + phase),
    }),
    title: '潮汐',
    description: '蓝色切片沿波峰依次起伏，像潮水涌入海湾，又循着同一条曲线退去。',
    palette: ['#09144c', '#112698', '#244beb', '#507eff', '#b6dbff'],
  },
  {
    name: 'Orbit',
    count: 180, tilt: 0.64, angle: -0.3, a: 102, b: 69,
    profile: (t: number, phase: number) => ({
      twist: 2 * t + phase, r: 213 + 42 * sin(t * 3 + phase), h: 66 * cos(t * 3 + phase),
    }),
    title: '环绕',
    description: '绿色的弧线绕出三个回环，远处的曲面缓缓转至眼前。',
    palette: ['#11351e', '#16633d', '#399b59', '#81c866', '#d3f796'],
  },
]

export const works = [
  ...loops.map(({ name, title, description, palette }) => ({ name, title, description, accent: palette[2] })),
  {
    name: 'Static',
    title: '失真',
    description: '一强一弱的心跳沿黑色球体逐层传下。信号短暂中断，彩色噪点从切片间溢出。',
    accent: '#151519',
    createSignal,
    pulseRate,
  },
]

export function sections(index: number, phase: number) {
  const work = loops[index]
  const { count, a, b } = work
  const tilt = work.tilt + 0.09 * sin(phase)
  const angle = work.angle + 0.08 * cos(phase)
  const project = (x: number, y: number, z: number) => {
    const v = y * cos(tilt) - z * sin(tilt)
    return {
      x: x * cos(angle) - v * sin(angle),
      y: x * sin(angle) + v * cos(angle),
      z: y * sin(tilt) + z * cos(tilt),
    }
  }

  // Each slice lies in the radial plane of the loop. Its two axes project
  // to the columns of a 2D transform, preserving the true elliptical profile.
  return Array.from({ length: count }, (_, i) => {
    const t = (i / count) * tau
    const { twist, r, h } = work.profile(t, phase)
    const center = project(r * cos(t), r * sin(t), h)
    const u = project(a * cos(twist) * cos(t), a * cos(twist) * sin(t), a * sin(twist))
    const v = project(-b * sin(twist) * cos(t), -b * sin(twist) * sin(t), b * cos(twist))
    return { center, u, v, depth: sin(t) }
  }).sort((a, b) => a.depth - b.depth)
}

export function drawSculpture(ctx: CanvasRenderingContext2D, index: number, phase: number) {
  const { width, height } = ctx.canvas
  ctx.clearRect(0, 0, width, height)
  const scale = Math.min(width / 710, height / 654)
  const colors = loops[index].palette
  const slices = sections(index, phase)
  for (const { center, u, v } of slices) {
    ctx.setTransform(
      u.x * scale, u.y * scale, v.x * scale, v.y * scale,
      width / 2 + center.x * scale, height / 2 + center.y * scale,
    )
    const shade = (center.y - 0.35 * center.z) / 300
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
    gradient.addColorStop(0, colors[0])
    gradient.addColorStop(0.78 + 0.13 * shade, colors[1])
    gradient.addColorStop(0.944 + 0.047 * shade, colors[2])
    gradient.addColorStop(0.985 + 0.012 * shade, colors[3])
    gradient.addColorStop(1, colors[4])
    ctx.beginPath()
    ctx.arc(0, 0, 1, 0, tau)
    ctx.fillStyle = gradient
    ctx.fill()
  }
  ctx.resetTransform()
}
