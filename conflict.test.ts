import { expect, it, describe } from 'vitest'
import { RULES as R, units, HOUR, DAY, MIN } from '../shared/config'
import { provinces, zones, type World, type Army, type Pact, type Offer } from '../shared/model'
import { count, score, travel, warPrice } from '../shared/rules'
import { fresh, supply, economy } from '../server/base'
import { execute, reconcile, nextEvent } from '../server/engine'
import { strength } from '../server/combat'
const [[home], [target]] = zones
const id = (i: number) => 'u' + i
const tick = (s: World, ms: number) => reconcile(s, s.clock + ms)
function setup(n = 2, protect = false) {
  const s = fresh()
  s.clock = 1750000000000
  for (let i = 1; i <= n; i++)
    execute(s, id(i), {
      type: 'create',
      name: 'Nation ' + i,
      capital: 'City ' + i,
      tag: 'X' + String.fromCharCode(i + 64),
      color: R.colors[0],
      flag: 2,
    })
  if (!protect) tick(s, 12 * HOUR)
  return s
}
function answer(s: World, o: Offer, accept = true) {
  execute(s, id(o.to), { type: 'answer', id: o.id, accept })
}
function pact(s: World, x: number, y: number, pact: Pact = 'Alliance') {
  execute(s, id(x), { type: 'pact', to: y, pact })
  answer(s, s.offers.at(-1)!)
}
function army(s: World, countryId = 1, n = 3, at = zones[countryId - 1][0]) {
  const a: Army = {
    id: ++s.serial,
    at,
    countryId,
    name: 'Division',
    units: { Infantry: n },
    move: null,
    battle: null,
    org: 100,
    restedAt: 0,
  }
  s.armies.push(a)
  return a
}
function declare(s: World) {
  execute(s, 'u1', { type: 'war', to: 2, goal: 'Territorial conquest' })
}
function invade(s: World, a: Army, at = target) {
  execute(s, id(a.countryId), { type: 'move', id: a.id, at })
  reconcile(s, a.move!.arrivesAt)
}
const trade = {
  type: 'trade',
  to: 2,
  give: { resource: 'food', amount: 400 },
  want: { resource: 'money', amount: 800 },
} as const
describe('diplomatic rights and invitations', () => {
  it('rejects self-offers and unauthorized acceptance', () => {
    const s = setup(3)
    expect(() => execute(s, 'u1', { ...trade, to: 1 })).toThrow()
    execute(s, 'u1', trade)
    expect(() => execute(s, 'u3', { type: 'answer', id: s.offers[0].id, accept: true })).toThrow()
  })
  it('never creates a declined treaty', () => {
    const s = setup()
    execute(s, 'u1', { type: 'pact', to: 2, pact: 'Alliance' })
    answer(s, s.offers[0], false)
    expect(s.relations).toHaveLength(0)
    expect(s.offers).toHaveLength(0)
  })
  it('expires offers at the configured deadline', () => {
    const s = setup()
    execute(s, 'u1', trade)
    const o = s.offers[0]
    tick(s, R.offerTime)
    expect(() => answer(s, o)).toThrow('EXPIRED')
  })
  it('rechecks the sender and recipient before either side is debited', () => {
    for (const [i, key] of [
      [0, 'food'],
      [1, 'money'],
    ] as const) {
      const s = setup()
      execute(s, 'u1', trade)
      s.countries[i].stock[key] = 0
      const before = s.countries.map((c) => ({ ...c.stock }))
      expect(() => answer(s, s.offers[0])).toThrow('AFFORDABLE')
      expect(s.countries.map((c) => c.stock)).toEqual(before)
    }
  })
  it('prevents war during a pact and its cancellation cooldown', () => {
    const s = setup()
    pact(s, 1, 2, 'Non-aggression')
    expect(() => declare(s)).toThrow('PACT')
    execute(s, 'u1', { type: 'break', to: 2 })
    tick(s, R.pactCooldown - 1)
    expect(() => declare(s)).toThrow('TRUCE')
    tick(s, 1)
    declare(s)
    expect(s.wars).toHaveLength(1)
  })
  it('calls only original leaders’ direct allies, never an ally of a joiner', () => {
    const s = setup(6)
    pact(s, 1, 3)
    pact(s, 2, 4, 'Defensive pact')
    pact(s, 3, 5)
    pact(s, 1, 6, 'Defensive pact')
    declare(s)
    expect(s.offers.map((o) => o.to).sort()).toEqual([3, 4])
    answer(
      s,
      s.offers.find((o) => o.to === 3)!
    )
    answer(s, s.offers[0], false)
    expect(s.offers).toHaveLength(0)
    expect(s.wars[0].participants.map((t) => t.countryId)).toEqual([1, 2, 3])
  })
  it('allows defensive allies to join after activation', () => {
    const s = setup(3)
    pact(s, 2, 3, 'Defensive pact')
    declare(s)
    tick(s, HOUR)
    answer(s, s.offers[0])
    expect(s.wars[0].participants.at(-1)).toMatchObject({ side: -1, reason: 'Defensive pact' })
  })
  it('prevents an invited ally breaking a non-aggression pact by joining', () => {
    const s = setup(3)
    pact(s, 1, 3)
    pact(s, 2, 3, 'Non-aggression')
    declare(s)
    expect(() => answer(s, s.offers[0])).toThrow('CONFLICTING')
  })
  it('enforces protection on both sides independently', () => {
    const s = setup(2, true)
    s.countries[0].protectedUntil = s.clock
    expect(() => declare(s)).toThrow('PROTECTION')
    s.countries.reverse()
    expect(() => execute(s, 'u2', { type: 'war', to: 1, goal: 'Reparations' })).toThrow('PROTECTION')
  })
  it('blocks duplicate war and scales fees with size, diplomacy and recent declarations', () => {
    const s = setup(3),
      price = warPrice(s.land, s.wars, s.clock, 1, 2)
    s.land.find((p) => !p.owner)!.owner = 1
    expect(warPrice(s.land, s.wars, s.clock, 1, 2).money).toBeGreaterThan(price.money)
    declare(s)
    expect(() => declare(s)).toThrow('ALREADY')
    expect(() => execute(s, 'u1', { type: 'war', to: 3, goal: 'Reparations' })).toThrow('COOLDOWN')
    expect(warPrice(s.land, s.wars, s.clock, 1, 3).power).toBeGreaterThan(price.power)
    expect(warPrice(s.land, s.wars, s.clock, 1, 3, 4).money).toBeLessThan(price.money)
  })
})
describe('organization, production and marches', () => {
  it('spends manpower once and rolls an offline training queue forward', () => {
    const s = setup(),
      c = s.countries[0],
      before = c.stock.manpower
    s.cities[0].buildings.Barracks = 1
    for (let i = 0; i < 5; i++) execute(s, 'u1', { type: 'train', at: home, item: 'Infantry' })
    expect(c.stock.manpower).toBe(before - units.Infantry.cost.manpower)
    tick(s, DAY * 2)
    expect(s.armies).toHaveLength(1)
    expect(count(s.armies[0])).toBe(5)
  })
  it('splits and merges without duplicating units', () => {
    const s = setup(),
      a = army(s)
    execute(s, 'u1', { type: 'split', id: a.id, name: 'East', item: 'Infantry' })
    expect(s.armies.map(count)).toEqual([2, 1])
    execute(s, 'u1', { type: 'merge', id: a.id, other: s.armies[1].id })
    expect(s.armies.map(count)).toEqual([3])
  })
  it('prevents teleportation, forged commands and peacetime invasion', () => {
    const s = setup(),
      a = army(s)
    const at = provinces.find((p) => !p.zone && !p.adj.includes(home))!.id
    s.land[at].owner = 1
    expect(() => execute(s, 'u1', { type: 'move', id: a.id, at })).toThrow('NOT ADJACENT')
    expect(() => execute(s, 'u2', { type: 'move', id: a.id, at })).toThrow('NOT YOUR ARMY')
    expect(() => invade(s, a)).toThrow('NOT AT WAR')
  })
  it('permits repositioning during mobilization and prohibits a second move', () => {
    const s = setup(),
      a = army(s)
    declare(s)
    const move = { type: 'move', id: a.id, at: zones[0][1] } as const
    execute(s, 'u1', move)
    expect(() => execute(s, 'u1', move)).toThrow('ARMY BUSY')
    reconcile(s, a.move!.arrivesAt - 1)
    expect(a.at).toBe(home)
    tick(s, 1)
    expect(a.at).toBe(move.at)
    expect(s.wars[0].status).toBe('MOBILIZING')
  })
  it('models terrain mobility, road speed, technology, composition and supply', () => {
    const s = setup(),
      a = army(s),
      tech = s.countries[0].tech
    const plains = provinces.find((p) => p.terrain === 'Plains')!.id,
      mountains = provinces.find((p) => p.terrain === 'Mountains')!.id
    const base = travel(a, plains, s.cities[0], tech, 0)
    expect(travel(a, mountains, s.cities[0], tech, 0)).toBeGreaterThan(base)
    expect(travel(a, plains, s.cities[0], tech, 2)).toBeGreaterThan(base)
    a.units.Artillery = 1
    expect(travel(a, plains, s.cities[0], tech, 0)).toBeGreaterThan(base)
    tech.Logistics = 4
    s.cities[0].buildings.Roads = 5
    expect(travel(a, plains, s.cities[0], tech, 0)).toBeLessThan(base)
  })
  it('degrades supply with distance and restores it with depots', () => {
    const s = setup(),
      a = army(s)
    expect(supply(s, a)).toBe(0)
    for (const p of s.land) p.owner = 1
    const far = provinces.find((p) => {
      a.at = p.id
      return supply(s, a) === 2
    })
    expect(far).toBeDefined()
    s.cities[0].buildings.Depot = 5
    s.cities[0].buildings.Roads = 5
    expect(supply(s, a)).toBe(0)
  })
})
describe('war and settlement', () => {
  it('rejects even one millisecond before mobilization completes', () => {
    const s = setup(),
      a = army(s)
    declare(s)
    tick(s, 60 * MIN - 1)
    expect(() => invade(s, a)).toThrow('MOBILIZATION NOT COMPLETE')
    expect(s.combats).toHaveLength(0)
    expect(a.move).toBeNull()
    tick(s, 1)
    expect(s.wars[0].status).toBe('ACTIVE')
  })
  it('applies armor terrain and support penalties', () => {
    const s = setup(),
      a = army(s)
    a.units = { Armor: 1 }
    const mountain = provinces.find((p) => p.terrain === 'Mountains')!.id
    expect(strength(s, a, home, true)).toBeGreaterThan(strength(s, a, mountain, true))
    a.units = { Artillery: 1 }
    const solo = strength(s, a, home, true)
    a.units.Infantry = 1
    expect(strength(s, a, home, true)).toBeGreaterThan(solo + 1000)
  })
  it('fortifications repel a force that would win in the open', () => {
    for (const fort of [0, 5]) {
      const s = setup(),
        a = army(s, 1, 2)
      s.cities[1].buildings.Fort = fort
      declare(s)
      tick(s, HOUR)
      invade(s, a)
      expect(s.combats[0].ends - s.clock).toBeGreaterThanOrEqual(3 * MIN)
      tick(s, 10 * MIN)
      expect(s.land[target].occupier).toBe(fort ? null : 1)
    }
  })
  it('supports reinforcements at the same battle', () => {
    const s = setup(),
      a = army(s, 1, 1),
      b = army(s, 1, 2)
    declare(s)
    tick(s, HOUR)
    for (const unit of [a, b]) execute(s, 'u1', { type: 'move', id: unit.id, at: target })
    reconcile(s, nextEvent(s))
    expect(s.combats).toHaveLength(1)
    expect(a.battle).toBe(b.battle)
    tick(s, 10 * MIN)
    expect(s.land[target].occupier).toBe(1)
  })
  it('captures and then liberates the capital without erasing its owner', () => {
    const s = setup(),
      a = army(s, 1, 2),
      b = army(s, 2, 10, zones[1][1])
    declare(s)
    tick(s, HOUR)
    invade(s, a)
    tick(s, 10 * MIN)
    expect(economy(s, s.countries[1]).penalty).toBe(true)
    expect(s.land[target].owner).toBe(2)
    expect(score(s.wars[0], s.land, s.cities, s.countries)).toBeGreaterThanOrEqual(R.score.capital)
    invade(s, b)
    tick(s, 10 * MIN)
    expect(s.land[target].occupier).toBeNull()
    expect(economy(s, s.countries[1]).penalty).toBe(false)
  })
  it('cancels unfinished battles at white peace and recalls forces', () => {
    const s = setup(),
      a = army(s)
    declare(s)
    tick(s, HOUR)
    invade(s, a)
    execute(s, 'u2', { type: 'peace', term: 'Status quo', warId: s.wars[0].id, to: 1, concede: false })
    answer(s, s.offers[0])
    tick(s, HOUR)
    expect(a.at).toBe(home)
    expect(a.battle).toBeNull()
    expect(s.combats).toHaveLength(0)
    expect(s.land[target].occupier).toBeNull()
  })
  it('revalidates reparations on acceptance and blocks duplicate settlement', () => {
    const s = setup(),
      a = army(s)
    execute(s, 'u1', { type: 'war', to: 2, goal: 'Reparations' })
    tick(s, HOUR)
    invade(s, a)
    tick(s, 10 * MIN)
    execute(s, 'u1', { type: 'peace', term: 'Reparations', warId: s.wars[0].id, to: 2, concede: false })
    const o = s.offers[0]
    s.countries[1].stock.money = 0
    expect(() => answer(s, o)).toThrow('INSUFFICIENT')
    s.countries[1].stock.money = R.reparations
    answer(s, o)
    expect(s.countries[1].stock.money).toBe(0)
    expect(() => answer(s, o)).toThrow('ANSWERED')
  })
})
it('requires both war leaders to approve an allied white-peace suggestion', () => {
  const s = setup(3)
  pact(s, 1, 3)
  declare(s)
  answer(s, s.offers[0])
  tick(s, HOUR)
  const request = { type: 'peace', to: 1, warId: s.wars[0].id, term: 'Status quo', concede: false } as const
  expect(() => execute(s, 'u3', { ...request, to: 2 })).toThrow('WAR LEADER')
  execute(s, 'u3', request)
  answer(s, s.offers[0])
  expect(s.wars[0].status).toBe('ACTIVE')
  expect(s.offers[0]).toMatchObject({ from: 1, to: 2 })
  answer(s, s.offers[0])
  expect(s.wars[0].status).toBe('ENDED')
})
