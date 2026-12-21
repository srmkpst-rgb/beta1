import { useEffect, useRef, useState } from 'react'
import { Crosshair, Layers, Plus, Minus, Expand } from 'lucide-react'
import { provinces, type View } from '../shared/model'
import { paths, atlas, city, path, type Ctx } from './art'
import { enemies, control } from '../shared/rules'
type Props = {
  v?: View
  selected?: number
  select?: (i: number) => void
  focus?: { id: number }
  now?: number
}
type Cam = { x: number; y: number; z: number }
let texture: HTMLCanvasElement | undefined
const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(max, x))
const pairs = provinces.flatMap((p) =>
  p.adj
    .filter((i) => i > p.id)
    .map((i) => {
      const edge = p.shape.filter(
        ([x, y], index) => index && provinces[i].shape.some(([a, b]) => x === a && y === b)
      )
      return { a: p.id, b: i, path: path(edge) }
    })
)
const font = '"Manrope Variable",sans-serif'
function label(g: Ctx, text: string, x: number, y: number, size: number, ink: string, bg: string) {
  g.font = '800 ' + size + 'px ' + font
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const w = Math.ceil(g.measureText(text).width / 2) + 7
  g.fillStyle = bg
  g.beginPath()
  g.roundRect(x - w, y - size / 2 - 4, 2 * w, size + 9, 4)
  g.fill()
  g.fillStyle = ink
  g.fillText(text, x, y + 1)
}
function render(canvas: HTMLCanvasElement, cam: Cam, props: Props, political: boolean) {
  const { v, selected } = props
  const g = canvas.getContext('2d')!,
    dpr = Math.min(devicePixelRatio, 2)
  const W = canvas.clientWidth,
    H = canvas.clientHeight,
    z = cam.z
  if (!W || !H) return
  if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
    canvas.width = W * dpr
    canvas.height = H * dpr
  }
  g.setTransform(dpr, 0, 0, dpr, 0, 0)
  g.clearRect(0, 0, W, H)
  const x0 = W / 2 - cam.x * z,
    y0 = H / 2 - cam.y * z
  g.translate(x0, y0)
  g.scale(z, z)
  g.lineJoin = 'round'
  const visible = provinces.filter(
    (p) => Math.abs(p.x - cam.x) < W / 2 / z + 170 && Math.abs(p.y - cam.y) < H / 2 / z + 160
  )
  if (!texture) texture = atlas()
  g.drawImage(texture, 0, 0, 2200, 1600)
  const nations = new Map(v?.countries.map((n) => [n.id, n]))
  const cities = new Map(v?.cities.map((c) => [c.id, c]))
  for (const p of visible) {
    const l = v?.land[p.id],
      n = l?.owner ? nations.get(l.owner) : null
    if (n) {
      g.fillStyle = n.color + (political ? 'a1' : '36')
      g.fill(paths[p.id])
      if (l?.occupier) {
        g.save()
        g.clip(paths[p.id])
        g.strokeStyle = nations.get(l.occupier)!.color
        g.lineWidth = 7
        for (let i = -220; i <= 220; i += 16) {
          g.beginPath()
          g.moveTo(p.x + i - 125, p.y + 125)
          g.lineTo(p.x + i + 125, p.y - 125)
          g.stroke()
        }
        g.restore()
      }
    }
    g.strokeStyle = n ? n.color : '#344b3f82'
    g.lineWidth = (n ? 3 : 1) / z
    g.stroke(paths[p.id])
  }
  if (v) {
    for (const edge of pairs) {
      const a = control(v.land[edge.a]),
        b = control(v.land[edge.b])
      if (a && b && a !== b) {
        g.strokeStyle = '#132634'
        g.lineWidth = 2 / z
        g.stroke(edge.path)
      }
      if (a && b && v.wars.some((w) => enemies(w, a, b))) {
        g.strokeStyle = '#e94833'
        g.lineWidth = 4 / z
        g.setLineDash([6 / z, 4 / z])
        g.stroke(edge.path)
        g.setLineDash([])
      }
    }
    for (const army of v.armies) {
      if (!army.move && !army.battle) continue
      const f = provinces[army.at],
        t = provinces[army.move?.destination ?? v.combats.find((b) => b.id === army.battle)?.at ?? army.at]
      g.beginPath()
      g.moveTo(f.x, f.y)
      g.lineTo(t.x, t.y)
      g.lineWidth = 3 / z
      g.setLineDash([7 / z, 5 / z])
      g.strokeStyle = army.move?.warId || army.battle ? '#cc3d28' : '#fff8cb'
      g.stroke()
      g.setLineDash([])
    }
  }
  if (selected !== undefined) {
    g.strokeStyle = '#1c3844'
    g.lineWidth = 5 / z
    g.stroke(paths[selected])
    g.strokeStyle = '#ffdf8c'
    g.lineWidth = 3 / z
    g.stroke(paths[selected])
    g.fillStyle = '#fff9b11e'
    g.fill(paths[selected])
  }
  const markers = visible.filter((p) => cities.has(p.id))
  for (const p of visible) {
    const c = cities.get(p.id)
    if (c) {
      const n = nations.get(c.countryId)!,
        cap = n.capital === c.id
      const close = markers.some(
        (q) => q !== p && Math.abs(q.x - p.x) * z < 120 && Math.abs(q.y - p.y) * z < 110
      )
      g.save()
      g.translate(p.x, p.y)
      const scale = clamp(z, 0.67, 1.36) / z
      g.scale(scale, scale)
      city(
        g,
        0,
        0,
        cap,
        n,
        v?.own.find((t) => t.id === p.id)
      )
      if ((z > 0.55 && !close) || selected === p.id || z > 1.12)
        label(
          g,
          (cap ? '♛  ' : '') + (c.name.length > 16 ? c.name.slice(0, 15) + '…' : c.name),
          0,
          25,
          12,
          '#ffe9b5',
          '#102434f5'
        )
      if (cap && z > 0.76 && H > 260)
        label(
          g,
          z < 1 || close || n.name.length > 15 ? n.tag : n.name.toUpperCase(),
          0,
          -69,
          12,
          '#fff5dc',
          '#14293bde'
        )
      g.restore()
    } else if (z > 0.81 && v) {
      // Keep province labels and potential values outside city and flag labels.
      const crowded = markers.some(
        (q) => Math.abs((q.x - p.x) * z) < 102 && (p.y - q.y) * z > -112 && (p.y - q.y) * z < 48
      )
      if (crowded && p.id !== selected) continue
      g.save()
      g.translate(p.x, p.y)
      g.scale(1 / z, 1 / z)
      g.textAlign = 'center'
      g.font = '800 ' + clamp(z * 12, 11, 15) + 'px ' + font
      g.lineWidth = 3
      g.strokeStyle = '#e6efd3bb'
      g.strokeText(p.name, 0, 6)
      g.fillStyle = '#233e3a'
      g.fillText(p.name, 0, 6)
      if (
        political &&
        !p.zone &&
        !v.land[p.id].owner &&
        p.adj.some((i) => v.land[i].owner === v.me?.id && !v.land[i].occupier)
      ) {
        g.beginPath()
        g.arc(0, -14, 8, 0, Math.PI * 2)
        g.fillStyle = '#103941d9'
        g.fill()
        g.strokeStyle = '#f6df97'
        g.lineWidth = 1.6
        g.beginPath()
        g.moveTo(-4, -14)
        g.lineTo(4, -14)
        g.moveTo(0, -18)
        g.lineTo(0, -10)
        g.stroke()
      }
      if (z > 1.32 && !p.zone && !v.land[p.id].owner)
        label(g, '+' + p.potential + ' ' + p.resource, 0, 22, 10, '#fff9d5', '#213b38c0')
      g.restore()
    }
  }
  if (v) {
    const marker = (x: number, y: number, text: string, bg: string) => {
      g.save()
      g.translate(x, y)
      g.scale(1 / z, 1 / z)
      label(g, text, 0, 0, 12, 'white', bg)
      g.restore()
    }
    for (const b of v.combats) {
      const p = provinces[b.at]
      marker(p.x, p.y - 21 / z, '⚔  Battle', '#af412c')
    }
    for (const j of v.jobs.filter((j) => j.kind === 'claim' || j.kind === 'found')) {
      const p = provinces[j.at]
      marker(p.x, p.y - 19 / z, j.kind === 'claim' ? '⚑ Claim' : '◆ Founding', '#214a59')
    }
    const seen = new Set<number>()
    for (const a of v.armies) {
      const p = provinces[a.at],
        m = a.move
      if (m) {
        const t = provinces[m.destination],
          f = clamp(((props.now ?? v.now) - m.startedAt) / (m.arrivesAt - m.startedAt), 0, 1)
        marker(p.x + (t.x - p.x) * f, p.y + (t.y - p.y) * f, '➤', '#193143')
      } else if (!seen.has(a.at)) {
        seen.add(a.at)
        marker(
          p.x + 29 / z,
          p.y - 9 / z,
          '⚑ ' + v.armies.filter((b) => b.at === a.at && !b.move).length,
          '#173649'
        )
      }
    }
  }
}
export default function MapBoard(props: Props) {
  const { v, focus, selected } = props
  const canvas = useRef<HTMLCanvasElement>(null),
    camera = useRef<Cam>({ x: 1100, y: 800, z: 0 })
  const state = useRef(props)
  state.current = props
  const [political, setPolitical] = useState(true),
    mode = useRef(political)
  mode.current = political
  const redraw = useRef(() => {}),
    zoom = useRef((_factor: number) => {})
  const home = v?.me?.capital
  const moving = v?.armies.some((a) => a.move)
  const key = JSON.stringify([
    v?.land,
    v?.cities,
    v?.countries,
    v?.own,
    v?.armies,
    v?.combats,
    v?.wars,
    v?.jobs.map((j) => j.id),
  ])
  useEffect(() => {
    const el = canvas.current!,
      cam = camera.current
    let raf = 0
    function draw() {
      if (!raf)
        raf = requestAnimationFrame(() => {
          raf = 0
          render(el, cam, state.current, mode.current)
        })
    }
    redraw.current = draw
    const fit = () => Math.min(el.clientWidth / 2130, el.clientHeight / 1560)
    function resize() {
      if (!cam.z && home != null) {
        const p = provinces[home]
        Object.assign(cam, { x: p.x, y: p.y, z: clamp(el.clientWidth / 850, 0.86, 1.46) })
      }
      if (home == null)
        Object.assign(cam, {
          x: el.clientWidth > 800 ? 785 : 1100,
          y: 800,
          z: Math.max(el.clientHeight / 1480, el.clientWidth / 2320),
        })
      draw()
    }
    const ro = new ResizeObserver(resize)
    ro.observe(el)
    resize()
    const pointers = new Map<number, { x: number; y: number }>()
    let startX = 0,
      startY = 0,
      moved = false
    const down = (e: PointerEvent) => {
      if (!state.current.v) return
      el.setPointerCapture(e.pointerId)
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      startX = e.clientX
      startY = e.clientY
      moved = pointers.size > 1
    }
    function pan(x: number, y: number, factor: number, dx = 0, dy = 0) {
      const z = clamp(cam.z * factor, Math.max(0.12, fit() * 0.8), 3.6)
      cam.x = clamp(cam.x + (x - el.clientWidth / 2) * (1 / cam.z - 1 / z) - dx / z, 0, 2200)
      cam.y = clamp(cam.y + (y - el.clientHeight / 2) * (1 / cam.z - 1 / z) - dy / z, 0, 1600)
      cam.z = z
      draw()
    }
    zoom.current = (factor) => {
      if (!factor) Object.assign(cam, { x: 1100, y: 800, z: fit() })
      else pan(el.clientWidth / 2, el.clientHeight / 2, factor)
      draw()
    }
    function move(e: PointerEvent) {
      const prev = pointers.get(e.pointerId)
      if (!prev) return
      const x = e.clientX,
        y = e.clientY,
        dx = x - prev.x,
        dy = y - prev.y
      moved = moved || Math.hypot(x - startX, y - startY) > 5
      pointers.set(e.pointerId, { x, y })
      if (pointers.size === 1) {
        pan(0, 0, 1, dx, dy)
        return
      }
      const other = [...pointers.entries()].find(([id]) => id !== e.pointerId)![1],
        rect = el.getBoundingClientRect()
      const f =
        Math.hypot(x - other.x, y - other.y) / Math.max(1, Math.hypot(prev.x - other.x, prev.y - other.y))
      pan((prev.x + other.x) / 2 - rect.left, (prev.y + other.y) / 2 - rect.top, f, dx / 2, dy / 2)
    }
    function up(e: PointerEvent) {
      if (!pointers.delete(e.pointerId) || moved || e.type === 'pointercancel') return
      const rect = el.getBoundingClientRect()
      const x = cam.x + (e.clientX - rect.left - el.clientWidth / 2) / cam.z,
        y = cam.y + (e.clientY - rect.top - el.clientHeight / 2) / cam.z
      const g = el.getContext('2d')!
      g.save()
      g.resetTransform()
      const id = paths.findIndex((p) => g.isPointInPath(p, x, y))
      g.restore()
      if (id >= 0) state.current.select?.(id)
    }
    function wheel(e: WheelEvent) {
      e.preventDefault()
      pan(e.offsetX, e.offsetY, Math.exp(-e.deltaY * 0.0016))
    }
    el.onpointerdown = down
    el.onpointermove = move
    el.onpointerup = up
    el.onpointercancel = up
    el.addEventListener('wheel', wheel, { passive: false })
    document.fonts.ready.then(draw)
    return () => {
      ro.disconnect()
      el.removeEventListener('wheel', wheel)
      cancelAnimationFrame(raf)
    }
  }, [home])
  useEffect(() => {
    if (focus) {
      const p = provinces[focus.id]
      Object.assign(camera.current, { x: p.x, y: p.y, z: 1.24 })
    }
    redraw.current()
  }, [focus])
  useEffect(() => redraw.current(), [key, selected, political, moving ? props.now : 0])
  return (
    <div className="board">
      <canvas ref={canvas} aria-label="Meridian province map" />
      {v && (
        <>
          <div className="mapTools">
            <button title="Zoom in" onClick={() => zoom.current(1.35)}>
              <Plus />
            </button>
            <button title="Zoom out" onClick={() => zoom.current(1 / 1.35)}>
              <Minus />
            </button>
            <button title="Fit continent" onClick={() => zoom.current(0)}>
              <Expand />
            </button>
            <button title="Find capital" onClick={() => home != null && props.select?.(home)}>
              <Crosshair />
            </button>
          </div>
          <button className="layer" onClick={() => setPolitical(!political)}>
            <Layers size={17} />
            {political ? 'Political' : 'Terrain'}
          </button>
          <div className="compass">
            N
            <svg width="46" height="46" viewBox="-25 -25 50 50">
              <circle r="17" fill="none" stroke="currentColor" />
              <path fill="currentColor" d="M0 -24L4 -4L22 0L4 4L0 23L-4 4L-22 0L-4 -4Z" />
              <path fill="#efd09a" d="M0 -22L4 -4L0 0L-4 4L-20 0L0 0Z" />
            </svg>
          </div>
        </>
      )}
    </div>
  )
}
