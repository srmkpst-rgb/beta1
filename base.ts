import {
  type World,
  type Country,
  type City,
  provinces,
  zones,
  type Economy,
  type Army,
  terrain,
  type Job,
} from '../shared/model'
import {
  RULES as R,
  resources,
  initial,
  branches,
  structures,
  type Building,
  type Cost,
  HOUR,
  terrains,
} from '../shared/config'
import { control, techPower, zero, load, bonus, territory } from '../shared/rules'
import type { Command } from '../shared/validation'
export class GameError extends Error {}
export function check(ok: unknown, msg = 'Invalid target'): asserts ok {
  if (!ok) throw new GameError(msg.toUpperCase())
}
export function find<T>(value: T | undefined | null, msg = 'Invalid target'): T {
  check(value != null, msg)
  return value
}
export const fresh = (): World => ({
  serial: 0,
  open: true,
  clock: 0,
  countries: [],
  land: provinces.map(({ id }) => ({ id, owner: null, occupier: null, warId: null })),
  cities: [],
  jobs: [],
  armies: [],
  offers: [],
  relations: [],
  wars: [],
  combats: [],
  notes: [],
})
export const country = (s: World, id: number) =>
  find(
    s.countries.find((c) => c.id === id),
    'Unknown country'
  )
export const owned = (s: World, id: number) => s.cities.filter((c) => c.countryId === id)
export const occupied = (s: World, c: Country) => !!s.land[c.capital].occupier
export function note(s: World, id: number, text: string) {
  s.notes.push({ id: ++s.serial, countryId: id, at: s.clock, text, read: false })
  const old = s.notes.filter((n) => n.countryId === id)
  if (old.length > 200) s.notes = s.notes.filter((n) => n.id !== old[0].id)
}
export const step = (c: Country, name: string) => {
  if (!c.tutorial.includes(name)) c.tutorial.push(name)
}
export const cityAt = (s: World, at: number) => s.cities.find((c) => c.id === at)
export const mine = (s: World, c: Country, at: number) => {
  const city = find(cityAt(s, at), 'Not your city')
  check(city.countryId === c.id, 'Not your city')
  check(!s.land[at].occupier, 'City occupied')
  return city
}
export function createCity(s: World, c: Country, id: number, name: string) {
  s.cities.push({
    id,
    name,
    countryId: c.id,
    population: id === c.capital ? R.population : R.newPopulation,
    role: 'General',
    buildings: {},
  })
  note(s, c.id, name + ' founded in ' + provinces[id].name + '.')
}
export const nameKey = (n: string) => n.normalize('NFKC').toUpperCase()
export function create(s: World, userId: string, a: Extract<Command, { type: 'create' }>) {
  check(!s.countries.some((c) => c.userId === userId), 'Already governs a country')
  check(!s.countries.some((c) => nameKey(c.name) === nameKey(a.name)), 'Country name taken')
  check(!s.countries.some((c) => c.tag === a.tag), 'Country tag taken')
  const zone = find(
    zones.find((t) => t.every((i) => !s.land[i].owner)),
    'World full'
  )
  const id = provinces[zone[0]].zone
  const c: Country = {
    id,
    name: a.name,
    tag: a.tag,
    color: a.color,
    flag: a.flag,
    capital: zone[0],
    protectedUntil: s.clock + R.protection,
    lastSeen: s.clock,
    lastCalculatedAt: s.clock,
    stock: { ...initial },
    carry: zero(),
    tech: Object.fromEntries(branches.map((b) => [b, 0])) as Country['tech'],
    userId,
    tutorial: [],
    version: 1,
  }
  s.countries.push(c)
  for (const i of zone) s.land[i].owner = id
  createCity(s, c, c.capital, a.capital)
  return c
}
export function pay(c: Country, cost: Cost) {
  for (const r of resources)
    check(c.stock[r] >= (cost[r] ?? 0), 'Not enough ' + (r === 'power' ? 'political power' : r))
  for (const r of resources) c.stock[r] -= cost[r] ?? 0
}
export function energy(city: City) {
  let generated = 0,
    used = 0
  for (const [name, l] of Object.entries(city.buildings)) {
    const n = structures[name as Building][3] * l
    if (n < 0) generated -= n
    else used += n
  }
  return { generated, used }
}
const pct = (n: number, modifier: number) => Math.floor((n * (100 + modifier)) / 100)
export function economy(s: World, c: Country): Economy {
  const sources: Economy['sources'] = [{ name: 'National base', amount: { ...R.baseIncome } }]
  let generated = R.energyBase,
    used = 0
  const land = territory(s.land, c.id),
    yieldTotal = zero()
  for (const p of land)
    if (!p.occupier) {
      const { potential, resource } = provinces[p.id]
      yieldTotal[resource as keyof Cost] += potential
    }
  sources.push({ name: 'Territory', amount: yieldTotal })
  for (const city of owned(s, c.id)) {
    if (s.land[city.id].occupier) continue
    const e = energy(city)
    generated += e.generated
    used += e.used
    const b = city.buildings,
      amt = zero()
    const role = (r: string) => bonus(city.role === r, R.specialty)
    amt.money = pct(
      Math.floor(city.population / R.taxPer) + (b.Market ?? 0) * structures.Market[5],
      role('Commercial') + bonus(city.id === c.capital, R.capital.tax)
    )
    amt.manpower = Math.floor(city.population / R.recruitPer)
    amt.food = pct((b.Farm ?? 0) * structures.Farm[5], role('Agricultural'))
    amt.steel = pct((b.Mill ?? 0) * structures.Mill[5], role('Industrial'))
    amt.oil = pct((b.Refinery ?? 0) * structures.Refinery[5], role('Industrial'))
    sources.push({ name: city.name, amount: amt })
  }
  const rates = zero(),
    penalty = occupied(s, c)
  const efficiency = (generated < used ? R.deficitEfficiency : 100) - bonus(penalty, R.occupation.economy)
  for (const source of sources) for (const r of resources) rates[r] += source.amount[r] ?? 0
  const admin = Math.min(
    Math.floor((rates.money * R.maxAdministration) / 100),
    Math.max(0, land.length - 3) * R.adminPer
  )
  rates.money = pct(
    rates.money - admin,
    -Math.min(R.taxPenaltyMax, Math.max(0, land.length - R.taxThreshold))
  )
  for (const r of resources) {
    const mod =
      r === 'food' || r === 'money'
        ? techPower(c.tech, 'Economy')
        : r === 'steel' || r === 'oil'
          ? techPower(c.tech, 'Industry')
          : r === 'power'
            ? techPower(c.tech, 'Administration')
            : 0
    rates[r] = Math.floor((pct(rates[r], mod) * efficiency) / 100)
  }
  return { generated, used, sources, admin, rates, efficiency, penalty }
}
export function accrue(c: Country, e: Economy, now: number) {
  const elapsed = Math.max(0, Math.min(now, c.lastSeen + R.passiveCap) - c.lastCalculatedAt)
  for (const r of resources) {
    const value = e.rates[r] * elapsed + c.carry[r]
    c.stock[r] += Math.floor(value / HOUR)
    c.carry[r] = value % HOUR
  }
  c.lastCalculatedAt = now
}
export function affordableAt(s: World, c: Country, j: Job, e: Economy) {
  let wait = 0
  for (const r of resources) {
    const need = (j.cost[r] ?? 0) - c.stock[r]
    if (need > 0)
      wait = Math.max(wait, e.rates[r] ? Math.ceil((need * HOUR - c.carry[r]) / e.rates[r]) : Infinity)
  }
  return wait === 0 || s.clock + wait <= c.lastSeen + R.passiveCap ? s.clock + wait : Infinity
}
export function supply(s: World, a: Army) {
  const c = country(s, a.countryId),
    seen = new Set([a.at]),
    queue = [[a.at, 0]]
  let debt = Infinity
  for (const [i, d] of queue) {
    const city = cityAt(s, i)
    if (city?.countryId === c.id && !s.land[i].occupier)
      debt = Math.min(debt, d - (city.buildings.Roads ?? 0) - (city.buildings.Depot ?? 0) * R.hubRange)
    for (const j of provinces[i].adj)
      if (control(s.land[j]) === c.id && !seen.has(j)) {
        seen.add(j)
        queue.push([j, d + 1])
      }
  }
  debt +=
    terrains[terrain(a.at)].supply +
    Math.floor(load(a) / (R.loadLimit + 1)) -
    R.range -
    Math.floor(c.tech.Logistics / R.logisticsTiersPerRange)
  return debt <= 0 ? 0 : debt <= R.range ? 1 : 2
}
