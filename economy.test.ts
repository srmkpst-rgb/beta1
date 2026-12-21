import { describe, it, expect } from 'vitest'
import {
  RULES as R,
  units,
  buildings,
  structures,
  initial,
  buildingCost,
  resources,
  MIN,
  HOUR,
  DAY,
  branches,
  techs,
} from '../shared/config'
import { zones, provinces, coast, type World } from '../shared/model'
import { canPay, claimPrice, duration, territory, zero } from '../shared/rules'
import { fresh, economy } from '../server/base'
import { execute, reconcile, nextEvent, view } from '../server/engine'
import { command } from '../shared/validation'
const start = 1750000000000,
  home = zones[0][0]
function setup(n = 1) {
  const s = fresh()
  reconcile(s, start)
  for (let i = 0; i < n; i++)
    execute(s, 'u' + i, {
      type: 'create',
      name: 'Realm ' + i,
      capital: 'City ' + i,
      tag: 'X' + String.fromCharCode(65 + i),
      color: R.colors[0],
      flag: 0,
    })
  return s
}
const farm = (s: World) => execute(s, 'u0', { type: 'build', at: home, item: 'Farm' })
const tick = (s: World, ms: number) => reconcile(s, s.clock + ms)
describe('Meridian geography', () => {
  it('forms a single connected graph of 144 unique provinces', () => {
    expect(provinces.length).toBe(R.provinces)
    const q = new Set([0])
    for (const i of q) for (const j of provinces[i].adj) q.add(j)
    expect(q.size).toBe(R.provinces)
    expect(new Set(provinces.map((p) => p.name)).size).toBe(q.size)
  })
  it('stores reciprocal adjacency with shared physical edges', () => {
    for (const p of provinces)
      for (const i of p.adj) {
        expect(provinces[i].adj).toContain(p.id)
        const pts = new Set(p.shape.map((x) => x.join(':')))
        expect(
          new Set(provinces[i].shape.map((x) => x.join(':')).filter((k) => pts.has(k))).size
        ).toBeGreaterThanOrEqual(2)
      }
  })
  it('assigns 24 disjoint connected triples, each with a neutral frontier', () => {
    expect(zones.length).toBe(R.zones)
    expect(new Set(zones.flat()).size).toBe(R.zones * 3)
    for (const [i, a, b] of zones) {
      expect(provinces[i].adj).toEqual(expect.arrayContaining([a, b]))
      expect([i, a, b].some((k) => provinces[k].adj.some((n) => !provinces[n].zone))).toBe(true)
    }
  })
  it('allocates all starters and rejects overflow without creating a country', () => {
    const s = setup(R.zones)
    expect(s.land.filter((p) => !p.owner)).toHaveLength(72)
    expect(s.cities).toHaveLength(R.zones)
    expect(() =>
      execute(s, 'u25', {
        type: 'create',
        name: 'Overflow',
        tag: 'ZZZ',
        capital: 'Moon',
        color: R.colors[0],
        flag: 1,
      })
    ).toThrow('WORLD FULL')
    expect(s.countries).toHaveLength(R.zones)
  })
  it('only exposes public cities, diplomacy and one player’s economy', () => {
    const s = setup(2)
    farm(s)
    const v = view(s, { id: 'u1', role: 'PLAYER', username: 'second', display: 'Second' }, 0)
    expect(v.jobs).toHaveLength(0)
    expect(v.cities[0]).not.toHaveProperty('buildings')
    expect(v.countries[0]).not.toHaveProperty('tech')
    expect(v.countries[0]).not.toHaveProperty('stock')
    expect(JSON.stringify(v)).not.toContain('userId')
  })
  it('rejects lower-case tags, unapproved colors and extra fields', () => {
    const a = { type: 'create', name: 'Abc', tag: 'OK', color: R.colors[1], flag: 0, capital: 'Town' }
    expect(command.safeParse(a).success).toBe(true)
    for (const extra of [
      { color: 'black' },
      { tag: 'az' },
      { capital: 'A' },
      { name: '<img>' },
      { id: 2 },
      { flag: 900 },
    ])
      expect(command.safeParse({ ...a, ...extra }).success).toBe(false)
  })
})
describe('historical accounting', () => {
  it('starts with exactly the configured balances and one capital', () => {
    const s = setup(),
      c = s.countries[0]
    expect(c.stock).toEqual(initial)
    expect(c.capital).toBe(home)
    expect(territory(s.land, c.id)).toHaveLength(3)
    expect(s.cities[0].id).toBe(home)
    expect(c.protectedUntil).toBe(start + 12 * HOUR)
  })
  it('limits passive income across many unrelated global reconciliations', () => {
    const s = setup(),
      c = s.countries[0],
      e = economy(s, c)
    for (let i = 0; i < 120; i++) tick(s, HOUR)
    for (const r of resources) expect(c.stock[r]).toBe(initial[r] + 24 * e.rates[r])
    expect(c.lastCalculatedAt).toBe(start + 5 * DAY)
    execute(s, 'u0', { type: 'read' })
    tick(s, HOUR)
    expect(c.stock.money).toBe(initial.money + 25 * e.rates.money)
  })
  it('preserves subunit remainders across arbitrary time slices', () => {
    const a = setup(),
      b = setup()
    for (let i = 0; i < 390; i++) tick(a, 6131)
    tick(b, 390 * 6131)
    expect(a.countries).toEqual(b.countries)
  })
  it('uses the original rate before an upgrade and the new rate after it', () => {
    const s = setup(),
      c = s.countries[0]
    s.cities[0].buildings.Farm = 2
    const before = economy(s, c).rates.food
    farm(s)
    const end = nextEvent(s)
    expect(end - start).toBeGreaterThan(HOUR)
    tick(s, 8 * HOUR)
    const after = economy(s, c).rates.food
    expect(after - before).toBe(structures.Farm[5])
    expect(c.stock.food).toBe(
      initial.food + Math.floor(((end - start) * before + (s.clock - end) * after) / HOUR)
    )
  })
  it('replays construction and research beyond the production cap', () => {
    const s = setup(),
      c = s.countries[0]
    c.stock.money = 100000
    c.stock.steel = 100000
    for (let i = 0; i < 5; i++) farm(s)
    execute(s, 'u0', { type: 'research', item: 'Logistics' })
    tick(s, 5 * DAY)
    expect(s.cities[0].buildings.Farm).toBe(5)
    expect(c.tech.Logistics).toBe(1)
    const events = s.notes.filter((n) => n.text.includes('Farm'))
    expect(events).toHaveLength(5)
    expect(events[4].at - start).toBeGreaterThan(DAY)
    expect(events[4].at - events[3].at).toBe(
      duration('build', 5, 'Farm', s.cities[0], true, c.tech, s.cities, false)
    )
  })
  it('makes a blocked head affordable at the exact millisecond', () => {
    const s = setup(),
      c = s.countries[0]
    c.stock.money = 0
    farm(s)
    execute(s, 'u0', { type: 'build', at: home, item: 'Grid' })
    const ready = Math.ceil((230 * HOUR) / economy(s, c).rates.money)
    tick(s, ready - 1)
    expect(s.jobs.every((j) => !j.startedAt)).toBe(true)
    tick(s, 1)
    expect(s.jobs[0].startedAt).toBe(start + ready)
    expect(s.jobs[1].startedAt).toBeNull()
    expect(c.stock.money).toBe(0)
  })
  it('never schedules an unaffordable start past the offline cap', () => {
    const s = setup(),
      c = s.countries[0]
    c.stock = zero()
    s.cities[0].buildings.Farm = 4
    farm(s)
    tick(s, 5 * DAY)
    expect(s.jobs[0].startedAt).toBeNull()
    expect(nextEvent(s)).toBe(Infinity)
  })
  it('reproduces frequent and infrequent reconciliation for mixed queues', () => {
    const s = setup()
    farm(s)
    farm(s)
    execute(s, 'u0', { type: 'build', at: home, item: 'Market' })
    execute(s, 'u0', { type: 'research', item: 'Economy' })
    const copy = structuredClone(s)
    tick(s, 2 * DAY)
    for (let i = 0; i < 288; i++) tick(copy, 10 * MIN)
    expect(s).toEqual(copy)
  })
  it('reduces output for power deficits and recovers with capacity', () => {
    const s = setup(),
      c = s.countries[0]
    s.cities[0].buildings.Refinery = 5
    expect(economy(s, c).efficiency).toBe(75)
    const rate = economy(s, c).rates.oil
    s.cities[0].buildings.Grid = 1
    expect(economy(s, c).efficiency).toBe(100)
    expect(economy(s, c).rates.oil).toBeGreaterThan(rate)
    expect(c.stock).not.toHaveProperty('energy')
  })
  it('calculates administrative pressure from additional land', () => {
    const s = setup(),
      c = s.countries[0]
    expect(economy(s, c).admin).toBe(0)
    for (const p of s.land) p.owner = 1
    expect(economy(s, c).admin).toBeGreaterThan(0)
    expect(economy(s, c).rates.money).toBeGreaterThanOrEqual(0)
  })
})
describe('queues, technologies and settlements', () => {
  it('charges only the active job and rejects a sixth job', () => {
    const s = setup(),
      c = s.countries[0]
    for (let i = 0; i < R.queue; i++) farm(s)
    expect(c.stock.money).toBe(initial.money - buildingCost('Farm', 1).money!)
    expect(s.jobs.filter((j) => j.startedAt)).toHaveLength(1)
    expect(() => execute(s, 'u0', { type: 'build', item: 'Mill', at: home })).toThrow('QUEUE FULL')
  })
  it('cancels waiting levels without skipping and reorders compatible work', () => {
    const s = setup()
    farm(s)
    farm(s)
    farm(s)
    execute(s, 'u0', { type: 'build', item: 'Grid', at: home })
    expect(() => execute(s, 'u0', { type: 'cancel', id: s.jobs[0].id })).toThrow('ALREADY STARTED')
    execute(s, 'u0', { type: 'cancel', id: s.jobs[1].id })
    expect(s.jobs[1].level).toBe(2)
    expect(s.jobs[1].cost).toEqual(buildingCost('Farm', 2))
    execute(s, 'u0', { type: 'promote', id: s.jobs[2].id })
    reconcile(s, nextEvent(s))
    expect(s.jobs.find((j) => j.startedAt)?.item).toBe('Grid')
  })
  it('applies capital speed with a hard upper bound', () => {
    const s = setup(),
      c = s.countries[0]
    const time = (cap: boolean) => duration('build', 1, 'Farm', s.cities[0], cap, c.tech, s.cities, false)
    expect(time(false)).toBe(4 * MIN)
    expect(time(true)).toBe(Math.ceil((4 * MIN) / 1.15))
    c.tech.Industry = 4
    s.cities[0].buildings.Factory = 5
    expect(time(true)).toBe((4 * MIN) / 1.6)
  })
  it.each(buildings)('builds %s through five levels, with costs and time increasing', (item) => {
    const s = setup(),
      c = s.countries[0]
    c.stock.money = 1000000
    c.stock.steel = 1000000
    let cost = 0,
      time = 0
    for (let l = 1; l <= 5; l++) {
      execute(s, 'u0', { type: 'build', at: home, item })
      const job = s.jobs[0]
      expect(job.cost.money).toBeGreaterThan(cost)
      cost = job.cost.money!
      expect(nextEvent(s) - s.clock).toBeGreaterThan(time)
      time = nextEvent(s) - s.clock
      reconcile(s, nextEvent(s))
      expect(s.cities[0].buildings[item]).toBe(l)
    }
    expect(() => execute(s, 'u0', { type: 'build', at: home, item })).toThrow('MAX LEVEL')
  })
  it('increases population, tax and manpower through roads', () => {
    const s = setup(),
      c = s.countries[0],
      before = economy(s, c)
    execute(s, 'u0', { type: 'build', at: home, item: 'Roads' })
    tick(s, 5 * MIN)
    expect(economy(s, c).rates.manpower).toBeGreaterThan(before.rates.manpower)
    expect(economy(s, c).rates.money).toBeGreaterThan(before.rates.money)
  })
  it('supports reversible specialization with costs', () => {
    const s = setup(),
      c = s.countries[0]
    farm(s)
    tick(s, 5 * MIN)
    const food = economy(s, c).rates.food
    execute(s, 'u0', { type: 'specialize', at: home, role: 'Agricultural' })
    expect(economy(s, c).rates.food).toBeGreaterThan(food)
    execute(s, 'u0', { type: 'specialize', at: home, role: 'General' })
    expect(economy(s, c).rates.food).toBe(food)
  })
  it.each(branches)('enforces sequential tiers for %s', (item) => {
    const s = setup(),
      c = s.countries[0]
    c.stock.money = 100000
    for (let i = 1; i <= techs[item].length; i++) {
      execute(s, 'u0', { type: 'research', item })
      expect(s.jobs[0].level).toBe(i)
      expect(() => execute(s, 'u0', { type: 'research', item })).toThrow('SLOTS FULL')
      reconcile(s, nextEvent(s) - 1)
      expect(c.tech[item]).toBe(i - 1)
      tick(s, 1)
      expect(c.tech[item]).toBe(i)
    }
    expect(() => execute(s, 'u0', { type: 'research', item })).toThrow('UNAVAILABLE')
  })
  it('unlocks a second slot with research center level four', () => {
    const s = setup()
    s.cities[0].buildings.Lab = 4
    execute(s, 'u0', { type: 'research', item: 'Military' })
    execute(s, 'u0', { type: 'research', item: 'Defense' })
    expect(s.jobs).toHaveLength(2)
  })
  it('requires military buildings, tech and manpower', () => {
    const s = setup(),
      c = s.countries[0],
      a = { type: 'train', item: 'Armor', at: home } as const
    expect(() => execute(s, 'u0', a)).toThrow('REQUIRES')
    s.cities[0].buildings.Garage = 1
    expect(() => execute(s, 'u0', a)).toThrow('RESEARCH')
    c.tech.Military = 2
    c.stock.manpower = 0
    execute(s, 'u0', a)
    expect(s.jobs[0].startedAt).toBeNull()
    expect(canPay(c.stock, units.Armor.cost)).toBe(false)
  })
  it('rejects non-adjacent, reserved and contested claims and scales price', () => {
    const s = setup(2),
      unowned = provinces.filter((p) => !p.zone)
    const far = unowned.find((p) => p.adj.every((i) => s.land[i].owner !== 1))!.id
    expect(() => execute(s, 'u0', { type: 'claim', at: far })).toThrow('NOT ADJACENT')
    expect(() => execute(s, 'u0', { type: 'claim', at: zones[2][0] })).toThrow('RESERVED')
    const at = unowned.find((p) => p.adj.includes(home) && p.adj.includes(zones[1][0]))!.id,
      price = claimPrice(s.land, 1)
    execute(s, 'u0', { type: 'claim', at })
    expect(() => execute(s, 'u1', { type: 'claim', at })).toThrow('IN PROGRESS')
    tick(s, R.claimTime)
    expect(claimPrice(s.land, 1).power).toBeGreaterThan(price.power)
  })
  it('prevents founding on foreign or duplicate sites', () => {
    const s = setup(2),
      at = zones[0][1]
    expect(() => execute(s, 'u0', { type: 'found', at: zones[1][0], name: 'Bad' })).toThrow('NOT YOUR')
    execute(s, 'u0', { type: 'found', at, name: 'Outpost' })
    expect(() => execute(s, 'u0', { type: 'found', at, name: 'Twice' })).toThrow('PLANNED')
    tick(s, R.foundTime)
    expect(s.cities[2].population).toBeLessThan(s.cities[0].population)
  })
})
it('places each label inside its selectable polygon', () => {
  for (const { x, y, shape } of provinces) {
    const inside = shape.slice(1).reduce((v, [a, b], i) => {
      const [c, d] = shape[i]
      return b > y != d > y && x < a + ((y - b) * (c - a)) / (d - b) ? !v : v
    }, false)
    expect(inside).toBe(true)
  }
})
it('covers the continent up to vertex rounding tolerance', () => {
  const area = (ps: number[][]) =>
    Math.abs(ps.slice(1).reduce((v, [a, b], i) => v + a * ps[i][1] - b * ps[i][0], 0) / 2)
  expect(Math.abs(area(coast) - provinces.reduce((n, p) => n + area(p.shape), 0))).toBeLessThan(2)
})
