import {
  RULES as R,
  resources,
  techBonus,
  types,
  units,
  MIN,
  terrains,
  HOUR,
  type Unit,
  type Cost,
  type Branch,
} from './config'
import {
  provinces,
  terrain,
  type Levels,
  type Land,
  type City,
  type War,
  type Army,
  type Relation,
  type Nation,
  type Stock,
  type Job,
} from './model'
export const zero = (): Stock => ({ money: 0, food: 0, steel: 0, oil: 0, manpower: 0, power: 0 })
export const canPay = (stock: Stock, cost: Cost) => resources.every((k) => stock[k] >= (cost[k] ?? 0))
export const control = (p: Land) => p.occupier ?? p.owner
export const territory = (land: Land[], id: number) => land.filter((p) => p.owner === id)
export const between = (a: number, b: number) => (r: Relation) =>
  r.a === Math.min(a, b) && r.b === Math.max(a, b)
export const side = (w: War, n: number) => w.participants.find((p) => p.countryId === n)?.side
export const enemies = (w: War, a: number, b: number) =>
  w.status !== 'ENDED' && !!side(w, a) && side(w, a) === -Number(side(w, b))
export const claimPrice = (land: Land[], id: number) => {
  const extra = Math.max(0, territory(land, id).length - 3)
  return { money: R.claimBase + extra * R.claimStep, power: R.claimPower + extra * R.claimPowerStep }
}
export const warPrice = (land: Land[], wars: War[], now: number, a: number, b: number, diplomacy = 0) => {
  const size = territory(land, a).length + territory(land, b).length
  const recent = wars.filter((w) => w.attacker === a && w.declared > now - 24 * HOUR).length
  return {
    money: Math.ceil(
      ((R.declaration.money + size * R.declaration.perProvince) * (100 - diplomacy * techBonus.Diplomacy)) /
        100
    ),
    power:
      R.declaration.power +
      recent * R.declaration.perRecent +
      Math.floor(size / R.declaration.sizeStep) * R.declaration.perExtra,
  }
}
export function warBlock(a: Nation, b: Nation, relations: Relation[], wars: War[], now: number) {
  if (a.protectedUntil > now || b.protectedUntil > now) return 'New player protection active'
  if (wars.some((w) => enemies(w, a.id, b.id))) return 'War already active'
  if (wars.some((w) => w.status !== 'ENDED' && side(w, a.id) && side(w, b.id))) return 'Fighting together'
  if (relations.some(between(a.id, b.id))) return 'Pact or truce active'
  if (wars.some((w) => w.attacker === a.id && w.declared + R.warCooldown > now))
    return 'War declaration cooldown'
  return ''
}
export const score = (w: War, land: Land[], cities: { id: number }[], nations: Nation[]) => {
  let value = w.points
  for (const p of land)
    if (p.warId === w.id && p.occupier) {
      const capital = nations.some((n) => n.capital === p.id),
        city = cities.some((c) => c.id === p.id)
      const bonus =
        w.goal === 'Territorial conquest' ||
        (w.goal === 'Border conquest' && provinces[p.id].adj.some((i) => land[i].owner === p.occupier))
      value +=
        Number(side(w, p.occupier)) *
        ((capital ? R.score.capital : city ? R.score.city : R.score.land) + (bonus ? R.score.goal : 0))
    }
  return value
}
export const techPower = (t: Levels, b: Branch) => t[b] * techBonus[b]
export const bonus = (active: boolean, pct: number) => (active ? pct : 0)
export function duration(
  kind: Job['kind'],
  level: number,
  item: string,
  city: City | undefined,
  capital: boolean,
  tech: Levels,
  cities: City[],
  penalty: boolean
) {
  const b = city?.buildings ?? {}
  const role = (s: string) => bonus(city?.role === s, R.specialty)
  let speed = 0,
    minutes = 0
  switch (kind) {
    case 'build':
      speed =
        bonus(capital, R.capital.build) + (b.Factory ?? 0) * R.factorySpeed + techPower(tech, 'Industry')
      minutes = R.buildMinutes[level - 1]
      break
    case 'train': {
      const unit = units[item as Unit]
      speed =
        bonus(capital, R.capital.train) +
        role('Military') +
        Math.max(0, (b[unit.building] ?? 0) - 1) * R.trainSpeed
      minutes = unit.minutes
      break
    }
    case 'research':
      speed =
        bonus(!penalty, R.capital.research) -
        bonus(penalty, R.occupation.research) +
        cities.reduce(
          (n, c) => n + (c.buildings.Lab ?? 0) * R.researchPer + bonus(c.role === 'Research', R.specialty),
          0
        )
      minutes = R.techMinutes[level - 1]
      break
    case 'claim':
      return R.claimTime
    case 'found':
      return R.foundTime
  }
  return Math.ceil((minutes * MIN * 100) / (100 + Math.min(R.maxSpeed, speed)))
}
export const count = (a: Army) => types.reduce((n, t) => n + (a.units[t] ?? 0), 0)
export const load = (a: Army) => types.reduce((n, t) => n + (a.units[t] ?? 0) * units[t].load, 0)
export const org = (a: Army, now: number) => (now >= a.restedAt ? 100 : a.org)
export function travel(a: Army, to: number, city: City | undefined, tech: Levels, supply: number) {
  const mobility = Math.min(...types.filter((t) => a.units[t]).map((t) => units[t].mobility))
  const speed = 100 + techPower(tech, 'Logistics') + (city?.buildings.Roads ?? 0) * R.infrastructureSpeed
  return Math.ceil(
    (R.moveMinutes * MIN * terrains[terrain(to)].move * 10000) / (mobility * speed * R.supply[supply])
  )
}
