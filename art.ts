import { provinces, coast, terrain, type Nation, type City } from '../shared/model'
import { terrains } from '../shared/config'
export type Ctx = CanvasRenderingContext2D
export function path(pts: number[][]) {
  const path = new Path2D()
  pts.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)))
  path.closePath()
  return path
}
export const paths = provinces.map((p) => path(p.shape))
export function poly(g: Ctx, color: string, ...xy: number[]) {
  g.beginPath()
  g.moveTo(xy[0], xy[1])
  for (let i = 2; i < xy.length; i += 2) g.lineTo(xy[i], xy[i + 1])
  g.closePath()
  g.fillStyle = color
  g.fill()
}
function shade(g: Ctx, x: number, y: number, r: number) {
  g.beginPath()
  g.ellipse(x + 2, y, r, r * 0.46, 0, 0, Math.PI * 2)
  g.fillStyle = '#152e3938'
  g.fill()
}
export function tree(g: Ctx, x: number, y: number, r: number, hue: number) {
  g.save()
  g.translate(x, y)
  g.scale(r, r)
  shade(g, 0, 0, 4.4)
  g.fillStyle = '#61533f'
  g.fillRect(-0.7, -5, 1.4, 5)
  const c = hue > 0.5 ? ['#285d4c', '#4e9050', '#88b658'] : ['#1d5351', '#347959', '#65a455']
  poly(g, c[0], 0, -15, -5, -4, 0, -2, 5, -4)
  poly(g, c[1], 0, -15, -5, -4, 0, -2)
  poly(g, c[2], 0, -15, -3.8, -8, 0, -7)
  g.restore()
}
function mountain(g: Ctx, x: number, y: number, h: number, snow: boolean) {
  g.save()
  g.translate(x, y)
  g.scale(h, h)
  poly(g, '#3c55483d', -0.84, 0, 1.2, 0.05, 0.38, 0.32, -0.72, 0.18)
  poly(
    g,
    snow ? '#697d87' : '#8a8562',
    -0.86,
    0,
    -0.35,
    -0.63,
    -0.13,
    -0.77,
    0,
    -1,
    0.78,
    0.02,
    0.31,
    0.19,
    -0.39,
    0.12
  )
  poly(
    g,
    snow ? '#abb6aa' : '#b9ad77',
    -0.86,
    0,
    -0.35,
    -0.63,
    -0.13,
    -0.77,
    0,
    -1,
    -0.14,
    -0.36,
    -0.39,
    0.12
  )
  poly(g, snow ? '#d9d6ba' : '#dbca88', -0.86, 0, -0.35, -0.63, -0.13, -0.77, -0.39, -0.15)
  poly(g, snow ? '#566c79' : '#717655', 0, -1, 0.78, 0.02, 0.31, 0.19, 0.22, -0.22)
  poly(g, snow ? '#879899' : '#a39961', -0.14, -0.36, 0.18, -0.66, 0.06, 0.09, -0.39, 0.12)
  if (snow) {
    poly(
      g,
      '#fff9e2',
      0,
      -1,
      -0.14,
      -0.77,
      -0.35,
      -0.63,
      -0.48,
      -0.43,
      -0.23,
      -0.57,
      -0.16,
      -0.43,
      0,
      -0.62,
      0.18,
      -0.46,
      0.36,
      -0.52
    )
    poly(g, '#d7e2df', 0, -1, 0.36, -0.52, 0.18, -0.46, 0, -0.62)
  }
  g.restore()
}
const outline = path(coast)
export function atlas() {
  const canvas = document.createElement('canvas'),
    factor = 1.5
  canvas.width = 2200 * factor
  canvas.height = 1600 * factor
  const g = canvas.getContext('2d')!
  g.scale(factor, factor)
  g.lineJoin = 'round'
  let seed = 2244
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (const [width, color] of [
    [105, '#71c7be16'],
    [60, '#7ed5c21e'],
    [28, '#79d5bc40'],
    [12, '#b4e3c290'],
    [5, '#ffe9af'],
  ] as const) {
    g.lineWidth = width
    g.strokeStyle = color
    g.stroke(outline)
  }
  g.save()
  g.translate(0, 6)
  g.fillStyle = '#46676a'
  g.fill(outline)
  g.restore()
  g.fillStyle = '#aabb77'
  g.fill(outline)
  for (const p of provinces) {
    const t = terrain(p.id),
      shape = paths[p.id]
    g.save()
    g.clip(shape)
    g.fillStyle = terrains[t].color
    g.fill(shape)
    for (let i = 1; i < p.shape.length; i++) {
      const [x, y] = p.shape[i - 1],
        [a, b] = p.shape[i]
      const m = p.x + (x - p.x) * 0.55,
        n = p.y + (y - p.y) * 0.55
      const u = p.x + (a - p.x) * 0.55,
        v = p.y + (b - p.y) * 0.55
      const tone = () =>
        rnd() > 0.48 ? 'rgba(255,254,176,' + rnd() * 0.18 + ')' : 'rgba(14,67,77,' + rnd() * 0.13 + ')'
      poly(g, tone(), p.x, p.y, m, n, u, v)
      poly(g, tone(), x, y, m, n, u, v)
      poly(g, tone(), x, y, u, v, a, b)
    }
    for (let k = 0; k < 45; k++) {
      const x = p.x + (rnd() - 0.5) * 174,
        y = p.y + (rnd() - 0.5) * 146
      poly(g, '#193f3915', x, y, x + 3, y - 1, x + 8, y, x + 1, y + 0.6)
    }
    if (t === 'Plains')
      for (let k = 0; k < 3; k++) {
        const x = p.x - 34 + k * 8,
          y = p.y + 11 - k * 2
        poly(g, ['#d8bf64', '#edd385', '#c6a757'][k], x, y, x + 7, y - 2, x + 16, y + 6, x + 9, y + 8)
      }
    g.restore()
  }
  for (const p of provinces) {
    const t = terrain(p.id)
    const props = [] as { x: number; y: number; r: number; rock: boolean }[]
    for (let i = 0; i < (t === 'Forest' ? 130 : 45); i++) {
      const x = p.x + 148 * (rnd() - 0.5),
        y = p.y + 138 * (rnd() - 0.5)
      if (!g.isPointInPath(paths[p.id], x * factor, y * factor)) continue
      const rock = t === 'Mountains' || (t === 'Hills' && rnd() > 0.45)
      const r = rock ? (t === 'Mountains' ? 24 + rnd() * 22 : 11 + rnd() * 12) : 0.52 + rnd() * 0.68
      if (props.some((a) => Math.hypot(x - a.x, y - a.y) < (rock ? 27 : t === 'Forest' ? 9 : 23))) continue
      if (t !== 'Desert') props.push({ x, y, r, rock })
      else if (i < 10) {
        poly(g, '#eecf8b', x - 14, y, x, y - 6, x + 14, y, x, y + 3)
        poly(g, '#c39a56', x, y - 6, x + 14, y, x, y + 3)
      }
    }
    for (const o of props.sort((a, b) => a.y - b.y)) {
      if (o.rock) mountain(g, o.x, o.y, o.r, t === 'Mountains')
      else tree(g, o.x, o.y, o.r, rnd())
    }
  }
  return canvas
}
function tower(g: Ctx, x: number, y: number, w: number, h: number, roof: string) {
  g.save()
  g.translate(x, y)
  g.scale(w, w)
  const k = h / w
  poly(g, '#6b7880', -1, -k, 1, -k, 1, -0.2, 0, 0.23, -1, -0.2)
  poly(g, '#fff0ca', -1, -k, 0, -k, 0, 0.23, -1, -0.2)
  poly(g, roof, -1.18, -k, 0, -k - 1, 1.18, -k, 0, -k + 0.45)
  poly(g, '#fff8cf88', -1.18, -k, 0, -k - 1, 0, -k + 0.45)
  g.fillStyle = '#263f4d'
  g.fillRect(-0.6, -0.55, 0.25, 0.46)
  g.restore()
}
export function city(g: Ctx, x: number, y: number, capital: boolean, n: Nation, own?: City) {
  g.save()
  g.translate(x, y)
  if (!capital) g.scale(0.75, 0.75)
  shade(g, 0, 1, 29)
  poly(g, '#596665', -28, 2, -8, -10, 25, 0, 26, 5, 1, 16, -23, 9)
  poly(g, '#f5da9c', -28, 2, -8, -10, 25, 0, 1, 12)
  const roof = '#a84c37'
  tower(g, -14, 0, 7, 12, roof)
  tower(g, 11, 1, 8, 10, roof)
  tower(g, -1, 1, 9, capital ? 22 : 13, capital ? '#bc8433' : roof)
  tower(g, -9, 6, 6, 7, roof)
  tower(g, 6, 7, 6, 8, roof)
  if (own?.buildings.Mill || own?.buildings.Factory || own?.buildings.Arsenal) {
    tower(g, 21, 2, 6, 8, '#49555b')
    g.fillStyle = '#7a4840'
    g.fillRect(19, -22, 4, 13)
    g.fillStyle = '#fce6ce'
    g.fillRect(19, -20, 4, 3)
  }
  if (own?.buildings.Grid) {
    g.save()
    g.translate(-22, -15)
    g.fillStyle = '#f4e6c7'
    g.fillRect(-1, 0, 2, 20)
    for (let i = 0; i < 3; i++) {
      g.rotate((2 * Math.PI) / 3)
      poly(g, '#fff9d2', 0, 0, -2, -6, 1, -14, 1, -3)
    }
    g.restore()
  }
  if (own?.buildings.Fort)
    for (let i = 0; i < 5; i++) tower(g, -18 + i * 9, 9 + 4 - Math.abs(2 - i) * 2, 4, 5, '#7c8181')
  if (capital) {
    g.fillStyle = '#263546'
    g.fillRect(-2, -53, 2, 25)
    poly(g, '#182633', -1, -54, 27, -54, 23, -45, 27, -37, -1, -37)
    poly(g, n.color, 0, -53, 25, -53, 21, -45, 25, -38, 0, -38)
    g.fillStyle = 'white'
    g.font = 'bold 12px serif'
    g.textAlign = 'center'
    g.fillText(glyph[n.flag], 11, -41)
  }
  g.restore()
}
export const glyph = ['☀︎', '▲', '♛', '✦', '≈', '✚']
