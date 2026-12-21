import { RULES as R, MIN, types, units, terrains } from '../shared/config'
import {
  type World,
  type Army,
  type Country,
  type Combat,
  type War,
  terrain,
  provinces,
} from '../shared/model'
import { count, control, enemies, side, travel, techPower, org, bonus } from '../shared/rules'
import { check, find, country, cityAt, note, supply, occupied } from './base'
import type { Command } from '../shared/validation'

function ready(s: World, c: Country, id: number) {
  const a = find(
    s.armies.find((t) => t.id === id && t.countryId === c.id),
    'Not your army'
  )
  check(!a.move && !a.battle, 'Army busy')
  return a
}
export function order(
  s: World,
  c: Country,
  cmd: Extract<Command, { type: 'move' | 'split' | 'merge' | 'rename' }>
) {
  const a = ready(s, c, cmd.id)
  if (cmd.type === 'rename') {
    a.name = cmd.name
    return
  }
  if (cmd.type === 'merge') {
    const b = ready(s, c, cmd.other)
    check(a !== b && a.at === b.at && count(a) + count(b) <= R.stackLimit, 'Invalid formation')
    for (const k of types) if (b.units[k]) a.units[k] = (a.units[k] ?? 0) + b.units[k]!
    a.org = Math.min(org(a, s.clock), org(b, s.clock))
    a.restedAt = Math.max(a.restedAt, b.restedAt)
    s.armies = s.armies.filter((t) => t !== b)
    return
  }
  if (cmd.type === 'split') {
    check(count(a) > 1 && a.units[cmd.item], 'Unit unavailable')
    a.units[cmd.item]!--
    s.armies.push({ ...a, id: ++s.serial, name: cmd.name, units: { [cmd.item]: 1 } })
    return
  }
  const to = cmd.at,
    opponent = control(s.land[to])
  check(opponent, 'Claim neutral territory first')
  let warId = null
  if (opponent !== c.id) {
    const war = find(
      s.wars.find((w) => enemies(w, c.id, opponent)),
      'Not at war'
    )
    check(war.status === 'ACTIVE', 'Mobilization not complete')
    check(side(war, s.land[to].owner!) !== undefined, 'Unrelated territory')
    check(!s.land[to].warId || s.land[to].warId === war.id, 'Different conflict')
    warId = war.id
  }
  check(provinces[a.at].adj.includes(to), 'Province not adjacent')
  check(
    !s.combats.some((b) => b.at === to && b.defender !== c.id && b.attacker !== c.id && b.warId !== warId),
    'Different conflict'
  )
  const duration = travel(a, to, cityAt(s, a.at), c.tech, supply(s, a))
  a.move = { origin: a.at, destination: to, startedAt: s.clock, arrivesAt: s.clock + duration, warId }
}
export function repatriate(s: World, a: Army) {
  if (control(s.land[a.at]) === a.countryId) return
  const c = country(s, a.countryId)
  const safe = s.land.filter((p) => control(p) === c.id)
  const p = safe.find((p) => p.id === c.capital) ?? safe[0]
  if (p) {
    a.at = p.id
    a.move = null
    a.battle = null
    note(s, c.id, a.name + ' withdrew to ' + provinces[p.id].name + '.')
  } else {
    s.armies = s.armies.filter((t) => t !== a)
    note(s, c.id, a.name + ' disbanded. No safe territory.')
  }
}
export function arrive(s: World, a: Army) {
  const m = find(a.move)
  a.move = null
  const at = m.destination,
    target = control(s.land[at])
  const battle = s.combats.find((b) => b.at === at)
  if (target === a.countryId) {
    a.at = at
    if (battle) a.battle = battle.id
    note(s, a.countryId, a.name + ' arrived in ' + provinces[at].name + '.')
    return
  }
  const war = s.wars.find((w) => w.id === m.warId && w.status === 'ACTIVE')
  if (
    !target ||
    !war ||
    !enemies(war, a.countryId, target) ||
    (battle && battle.warId !== war.id) ||
    (s.land[at].warId && s.land[at].warId !== war.id)
  ) {
    note(s, a.countryId, 'Front changed. ' + a.name + ' recalled.')
    repatriate(s, a)
    return
  }
  if (battle) {
    a.battle = battle.id
    note(s, a.countryId, a.name + ' reinforced ' + provinces[at].name + '.')
    return
  }
  const defenders = s.armies.filter((t) => t.at === at && !t.battle && !t.move && t.countryId === target)
  const size = count(a) + defenders.reduce((n, t) => n + count(t), 0)
  const b = {
    id: ++s.serial,
    warId: war.id,
    at,
    attacker: a.countryId,
    defender: target,
    started: s.clock,
    ends: s.clock + R.battleMinutes * MIN + size * R.perUnitSeconds * 1000,
  }
  s.combats.push(b)
  a.battle = b.id
  for (const t of defenders) t.battle = b.id
  for (const id of [target, a.countryId]) note(s, id, 'Battle started in ' + provinces[at].name + '.')
}
export function strength(s: World, a: Army, at: number, attack: boolean) {
  const c = country(s, a.countryId),
    t = terrains[terrain(at)]
  let raw = 0
  for (const key of types) {
    const u = units[key]
    const value = attack ? u.attack : u.defense
    raw += value * (a.units[key] ?? 0) * (attack && key === 'Armor' ? t.armor : 100)
  }
  const support = attack && !a.units.Infantry && !a.units.Armor && !a.units.Mechanized
  const modifiers = [
    100 + techPower(c.tech, attack ? 'Military' : 'Defense'),
    R.supply[supply(s, a)],
    org(a, s.clock),
    100 - bonus(occupied(s, c), R.occupation.organization),
    100 - bonus(support, R.supportPenalty),
  ]
  return modifiers.reduce((n, m) => Math.floor((n * m) / 100), raw)
}
export function resolve(s: World, b: Combat) {
  const w = find(s.wars.find((w) => w.id === b.warId))
  const attackers = s.armies.filter((a) => a.battle === b.id && side(w, a.countryId) === side(w, b.attacker))
  const defenders = s.armies.filter((a) => a.battle === b.id && !attackers.includes(a))
  const city = cityAt(s, b.at)
  const home = city?.countryId === b.defender ? city : null
  const fort = Math.max(
    0,
    (home?.buildings.Fort ?? 0) * R.fort -
      attackers.reduce((n, a) => n + (a.units.Artillery ?? 0) * R.artilleryBreach, 0)
  )
  const atk = attackers.reduce((v, a) => v + strength(s, a, b.at, true), 0)
  const garrison = R.garrison + Math.floor((home?.population ?? 0) / R.popDefense)
  const def = defenders.reduce((v, a) => v + strength(s, a, b.at, false), garrison * 100)
  const won =
    atk >
    Math.floor(
      (def * (terrains[terrain(b.at)].def + fort + bonus(home?.role === 'Fortress', R.specialty))) / 100
    )
  const victor = won ? b.attacker : b.defender
  w.points += Number(side(w, victor)) * (R.score.battle + bonus(w.goal === 'Reparations', R.score.goal))
  s.combats = s.combats.filter((t) => t !== b)
  for (const id of new Set([b.attacker, b.defender, ...attackers.map((a) => a.countryId)])) {
    note(
      s,
      id,
      'Battle ' +
        (side(w, id) === side(w, victor) ? 'won' : 'lost') +
        ' at ' +
        provinces[b.at].name +
        ' • ' +
        Math.round(atk / 100) +
        ' attack / ' +
        Math.round(
          (def * (terrains[terrain(b.at)].def + fort + bonus(home?.role === 'Fortress', R.specialty))) / 10000
        ) +
        ' defense.'
    )
  }
  if (won) {
    const p = s.land[b.at]
    const liberation = side(w, p.owner!) === side(w, b.attacker)
    p.occupier = liberation ? null : b.attacker
    p.warId = liberation ? null : w.id
    const owner = country(s, p.owner!)
    if (owner.capital === b.at)
      note(s, owner.id, liberation ? 'Capital liberated.' : 'Capital occupied. National penalties in effect.')
  }
  for (const a of [...attackers, ...defenders]) {
    const win = attackers.includes(a) === won
    a.battle = null
    a.org = win ? R.orgWinner : R.orgLoser
    a.restedAt = s.clock + Math.ceil((R.recoveryMinutes * MIN * 100) / R.supply[supply(s, a)])
    let loss = (win ? Math.floor : Math.ceil)((count(a) * (win ? R.lossWinner : R.lossLoser)) / 100)
    for (const k of types) {
      const n = Math.min(loss, a.units[k] ?? 0)
      if (n) {
        a.units[k]! -= n
        loss -= n
      }
    }
    if (!count(a)) {
      s.armies = s.armies.filter((t) => t !== a)
      continue
    }
    if (won && attackers.includes(a) && control(s.land[b.at]) === a.countryId) a.at = b.at
    repatriate(s, a)
  }
  // Orders that left a fallen province may still reach a friendly destination.
}
export function standDown(s: World, w: War) {
  const ids = s.combats.filter((b) => b.warId === w.id).map((b) => b.id)
  s.combats = s.combats.filter((b) => b.warId !== w.id)
  for (const a of [...s.armies]) {
    if (a.battle && ids.includes(a.battle)) a.battle = null
    if (a.move?.warId === w.id) a.move = null
    if (!a.battle && !a.move && side(w, a.countryId)) repatriate(s, a)
  }
}
