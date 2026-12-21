import { Delaunay } from 'd3-delaunay'
import clip from 'polygon-clipping'
import { writeFileSync } from 'node:fs'
import { RULES, terrains, type Terrain } from '../shared/config'
type Point = [number, number]
let seed = RULES.seed
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const dist = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1])
const coast: Point[] = []
for (let i = 0; i < 480; i++) {
  const t = (i * Math.PI) / 240
  const r =
    1 +
    0.13 * Math.sin(5 * t) +
    0.11 * Math.cos(8 * t) +
    0.067 * Math.cos(14 * t) +
    0.035 * Math.sin(29 * t) +
    0.043 * (rand() - 0.5)
  coast.push([Math.round(1100 + 835 * Math.cos(t) * r), Math.round(800 + 580 * Math.sin(t) * r)])
}
coast.push(coast[0])
const inside = ([x, y]: Point, polygon = coast) =>
  polygon.slice(1).reduce((v, [a, b], i) => {
    const [c, d] = polygon[i]
    return b > y != d > y && x < a + ((y - b) * (c - a)) / (d - b) ? !v : v
  }, false)
const points: Point[] = []
while (points.length < RULES.provinces) {
  let best = -1,
    p: Point = [0, 0]
  for (let i = 0; i < 180; i++) {
    const next: Point = [Math.round(rand() * 2200), Math.round(rand() * 1600)]
    if (!inside(next)) continue
    const score = Math.min(...points.map((q) => dist(next, q)), ...coast.map((q) => dist(next, q) * 1.86))
    if (score > best) {
      best = score
      p = next
    }
  }
  if (best < 0) throw Error('No seed')
  points.push(p)
}
const vor = Delaunay.from(points).voronoi([0, 0, 2200, 1600])
const syllables = [
  'Ash',
  'Eld',
  'Or',
  'Mar',
  'Kest',
  'Val',
  'Vey',
  'Ald',
  'Mir',
  'Hal',
  'Tor',
  'Sol',
  'Ros',
  'Bel',
  'Nar',
  'Cor',
  'Lys',
  'Dor',
  'Glen',
  'Cal',
  'Ith',
  'Kel',
  'Aer',
]
const endings = [
  'mere',
  'wick',
  'holm',
  'haven',
  'crest',
  'wyn',
  'fall',
  'mont',
  'bridge',
  'vale',
  'gate',
  'shire',
  'ford',
  'den',
  'port',
  'reach',
  'mar',
  'moor',
  'land',
]
const names = syllables.flatMap((s) => endings.map((e) => s + e))
const edges = new Map<string, number>()
const scraps: Point[][] = []
const provinces = points.map(([x, y], id) => {
  const parts = clip.intersection([vor.cellPolygon(id)], [coast])
  const main = parts.find((part) => inside([x, y], part[0]))!
  for (const part of parts) if (part !== main) scraps.push(part[0])
  const shape = main[0]
  const coastal = shape.some((p) => coast.some((c) => !dist(p, c)))
  const ridge = Math.sin(x / 120 + y / 180) + Math.cos(x / 190 - y / 90)
  const terrain: Terrain = coastal
    ? 'Coastal'
    : y > 1020 && x > 1000
      ? 'Desert'
      : ridge > 1.14
        ? 'Mountains'
        : ridge > 0.49
          ? 'Hills'
          : rand() > 0.57
            ? 'Forest'
            : 'Plains'
  const potential = terrain === 'Coastal' ? 18 : 12 + Math.floor(rand() * 10)
  return {
    id,
    x,
    y,
    shape,
    terrain,
    resource: terrains[terrain].resource,
    potential,
    zone: 0,
    name: names.splice(Math.floor(rand() * names.length), 1)[0],
    adj: [] as number[],
  }
})
// Coastal clipping can cut a small spit off its Voronoi cell. Attach it to
// the province sharing its shoreline instead of creating detached territory.
while (scraps.length) {
  const total = scraps.length
  for (const piece of scraps.slice()) {
    for (const p of provinces) {
      if (!piece.some((a) => p.shape.some((b) => dist(a, b) < 0.001))) continue
      const union = clip.union([piece], [p.shape])
      if (union.length === 1) {
        p.shape = union[0][0]
        scraps.splice(scraps.indexOf(piece), 1)
        break
      }
    }
  }
  if (scraps.length === total) throw Error('Unassigned coastline')
}
for (const p of provinces) p.shape = p.shape.map(([x, y]) => [+x.toFixed(2), +y.toFixed(2)])
for (const p of provinces)
  for (let i = 1; i < p.shape.length; i++) {
    const k = [p.shape[i - 1].join(','), p.shape[i].join(',')].sort().join('|')
    const q = edges.get(k)
    if (q === undefined) edges.set(k, p.id)
    else if (!p.adj.includes(q)) {
      p.adj.push(q)
      provinces[q].adj.push(p.id)
    }
  }
const triples = provinces.flatMap((p) => p.adj.flatMap((a, i) => p.adj.slice(i + 1).map((b) => [p.id, a, b])))
const zones: number[][] = []
for (let z = 1; z <= RULES.zones; z++) {
  const choices = triples.filter(
    (t) => t.every((i) => !provinces[i].zone) && (z !== 2 || provinces[t[0]].adj.includes(zones[0][0]))
  )
  const score = ([i, a, b]: number[]) => {
    const p = provinces[i]
    const near = provinces[a].adj.includes(b) ? 120 : 0
    if (z === 1) return near - dist(points[i], [1080, 820])
    if (z === 2) return near - 50 * [a, b].filter((k) => provinces[k].adj.includes(zones[0][0])).length
    return near + Math.min(...zones.map((t) => dist(points[t[0]], points[p.id])))
  }
  const pick = choices.sort((a, b) => score(b) - score(a))[0]
  if (!pick) throw Error('No triple')
  zones.push(pick)
  for (const i of pick) provinces[i].zone = z
}
console.log(
  zones.slice(0, 2),
  provinces.filter((p) => p.zone === 1).map((p) => p.adj.filter((i) => !provinces[i].zone)),
  provinces.filter((p) => !p.adj.length)
)
writeFileSync('shared/world.json', JSON.stringify({ coast, provinces, zones }))
