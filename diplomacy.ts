import { RULES as R, MIN, resources } from '../shared/config'
import { type World, type Country, type War, type Proposal, type Offer, provinces } from '../shared/model'
import { between, canPay, warBlock, warPrice, side, enemies, score } from '../shared/rules'
import { check, find, country, note, pay, cityAt } from './base'
import { standDown } from './combat'
import type { Command } from '../shared/validation'
function offer(s: World, from: number, to: number, p: Proposal) {
  check(
    !s.offers.some(
      (o) =>
        o.from === from &&
        o.to === to &&
        o.kind === p.kind &&
        (p.kind !== 'Call' || (o.kind === 'Call' && o.warId === p.warId))
    ),
    'Offer already pending'
  )
  s.offers.push({ id: ++s.serial, from, to, expires: s.clock + R.offerTime, ...p })
  note(
    s,
    to,
    country(s, from).name + ' • ' + (p.kind === 'Call' ? 'Ally call' : p.kind + ' offer') + ' received.'
  )
}
function truce(s: World, x: number, y: number, ms: number) {
  s.relations = s.relations.filter((r) => !between(x, y)(r))
  s.relations.push({
    id: ++s.serial,
    a: Math.min(x, y),
    b: Math.max(x, y),
    kind: 'Truce',
    until: s.clock + ms,
  })
}
function declare(s: World, c: Country, target: Country, goal: War['goal']) {
  const reason = warBlock(c, target, s.relations, s.wars, s.clock)
  check(!reason, reason)
  const a = c.id,
    b = target.id
  pay(c, warPrice(s.land, s.wars, s.clock, a, b, c.tech.Diplomacy))
  const w: War = {
    id: ++s.serial,
    attacker: a,
    defender: b,
    goal,
    declared: s.clock,
    status: 'MOBILIZING',
    activeAt: s.clock + R.WAR_MOBILIZATION_MINUTES * MIN,
    points: 0,
    participants: [
      { countryId: a, side: 1, reason: 'Attacking leader' },
      { countryId: b, side: -1, reason: 'Defending leader' },
    ],
  }
  s.wars.push(w)
  s.offers = s.offers.filter((o) => ![a, b].includes(o.from) || ![a, b].includes(o.to))
  for (const n of [c, target]) {
    note(s, n.id, 'War declared • ' + c.name + ' vs ' + target.name + '. Mobilization begins.')
    for (const r of s.relations) {
      if (r.a !== n.id && r.b !== n.id) continue
      if (r.kind === 'Alliance' || (r.kind === 'Defensive pact' && n.id === b)) {
        const ally = r.a === n.id ? r.b : r.a
        offer(s, n.id, ally, { kind: 'Call', warId: w.id, side: n.id === a ? 1 : -1 })
      }
    }
  }
}
export function validatePeace(s: World, o: Extract<Offer, { kind: 'Peace' }>) {
  const w = find(
    s.wars.find((w) => w.id === o.warId && w.status !== 'ENDED' && side(w, o.from)),
    'War ended'
  )
  if (![w.attacker, w.defender].includes(o.from)) {
    check(
      o.term === 'Status quo' && o.to === (side(w, o.from) === 1 ? w.attacker : w.defender),
      'Ask your war leader for status quo'
    )
    return w
  }
  check([w.attacker, w.defender].includes(o.to) && enemies(w, o.from, o.to), 'Send terms to opposing leader')
  // Only signatures from both original leaders can settle the war.
  if (o.term === 'Status quo') return w
  check([w.attacker, w.defender].includes(o.from) && w.status === 'ACTIVE', 'Leader terms only')
  const loser = o.winner === o.from ? o.to : o.from
  check(
    score(w, s.land, s.cities, s.countries) * Number(side(w, o.winner)) >= R.demandScore,
    'Insufficient war score'
  )
  if (o.term === 'Reparations') {
    check(w.goal === 'Reparations', 'Wrong war goal')
    check(country(s, loser).stock.money >= R.reparations, 'Insufficient reparations funds')
  } else {
    check(w.goal !== 'Reparations' && o.province != null, 'Invalid war goal')
    const p = s.land[o.province]
    check(
      p.owner === loser && p.warId === w.id && p.occupier === o.winner && country(s, loser).capital !== p.id,
      'Invalid occupation'
    )
    check(
      w.goal === 'Territorial conquest' || provinces[p.id].adj.some((i) => s.land[i].owner === o.winner),
      'Not a border conquest'
    )
  }
  return w
}
function settle(s: World, o: Extract<Offer, { kind: 'Peace' }>) {
  const w = validatePeace(s, o)
  if (![w.attacker, w.defender].includes(o.from)) {
    const other = o.to === w.attacker ? w.defender : w.attacker
    offer(s, o.to, other, { kind: 'Peace', term: 'Status quo', warId: w.id, winner: o.to })
    note(s, o.to, 'Status quo terms forwarded to ' + country(s, other).name + '.')
    return
  }
  const winner = country(s, o.winner),
    loser = country(s, o.winner === o.from ? o.to : o.from)
  if (o.term === 'Transfer') {
    const at = o.province!,
      p = s.land[at]
    p.owner = winner.id
    const city = cityAt(s, at)
    if (city) city.countryId = winner.id
    // Research is anchored at the non-transferable capital.
    s.jobs = s.jobs.filter((j) => j.at !== at)
  }
  if (o.term === 'Reparations') {
    pay(loser, { money: R.reparations })
    winner.stock.money += R.reparations
  }
  w.status = 'ENDED'
  w.settled = o.term
  for (const p of s.land)
    if (p.warId === w.id) {
      p.occupier = null
      p.warId = null
    }
  standDown(s, w)
  for (const a of w.participants) {
    note(
      s,
      a.countryId,
      'Peace agreed • ' +
        o.term +
        (o.term === 'Transfer' ? ' • ' + provinces[o.province!].name + ' to ' + winner.name : '')
    )
    for (const b of w.participants)
      if (a.side === 1 && b.side === -1) truce(s, a.countryId, b.countryId, R.warCooldown)
  }
  s.offers = s.offers.filter((t) => !('warId' in t) || t.warId !== w.id)
}
function answer(s: World, c: Country, id: number, accept: boolean) {
  const o = find(
    s.offers.find((t) => t.id === id && t.to === c.id),
    'Offer expired or answered'
  )
  const from = country(s, o.from)
  if (accept) {
    check(o.expires > s.clock, 'Offer expired')
    if (o.kind === 'Call') {
      const w = find(
        s.wars.find((w) => w.id === o.warId && w.status !== 'ENDED'),
        'War ended'
      )
      check(!side(w, c.id) && side(w, o.from) === o.side, 'Already joined')
      const pact = s.relations.find(between(o.from, c.id))
      check(
        pact && (pact.kind === 'Alliance' || (o.side === -1 && pact.kind === 'Defensive pact')),
        'Pact expired'
      )
      check(c.protectedUntil <= s.clock, 'New player protection active')
      for (const t of w.participants) {
        check(
          !s.wars.some((v) => v.status !== 'ENDED' && side(v, c.id) && side(v, t.countryId)),
          'Already in conflict'
        )
        if (t.side !== o.side) check(!s.relations.some(between(t.countryId, c.id)), 'Conflicting pact')
      }
      w.participants.push({ countryId: c.id, side: o.side, reason: pact.kind })
      for (const t of w.participants) note(s, t.countryId, c.name + ' joined via ' + pact.kind + '.')
      s.offers = s.offers.filter((t) => !(t.kind === 'Call' && t.warId === w.id && t.to === c.id))
    } else if (o.kind === 'Peace') settle(s, o)
    else {
      check(!s.wars.some((w) => enemies(w, o.from, c.id)), 'Countries at war')
      if (o.kind === 'Trade') {
        check(canPay(c.stock, o.want) && canPay(from.stock, o.give), 'Trade no longer affordable')
        pay(c, o.want)
        pay(from, o.give)
        for (const k of resources) {
          c.stock[k] += o.give[k] ?? 0
          from.stock[k] += o.want[k] ?? 0
        }
      } else {
        check(!s.relations.some(between(o.from, c.id)), 'Existing relationship')
        s.relations.push({
          id: ++s.serial,
          a: Math.min(o.from, c.id),
          b: Math.max(o.from, c.id),
          kind: o.pact,
          until: 0,
        })
        s.offers = s.offers.filter((t) => !(t.kind === 'Pact' && t.to === o.from && t.from === c.id))
      }
    }
  }
  s.offers = s.offers.filter((t) => t.id !== id)
  note(s, o.from, c.name + (accept ? ' accepted ' : ' declined ') + o.kind + '.')
  note(s, c.id, o.kind + (accept ? ' accepted' : ' declined') + ' • ' + from.name + '.')
}
export function diplomacy(
  s: World,
  c: Country,
  a: Extract<Command, { type: 'answer' | 'trade' | 'peace' | 'war' | 'pact' | 'break' }>
) {
  if (a.type === 'answer') return answer(s, c, a.id, a.accept)
  check(c.id !== a.to)
  const target = country(s, a.to)
  if (a.type === 'war') return declare(s, c, target, a.goal)
  if (a.type === 'peace') {
    const p: Proposal = {
      kind: 'Peace',
      warId: a.warId,
      term: a.term,
      province: a.province,
      winner: a.concede ? a.to : c.id,
    }
    validatePeace(s, { ...p, id: 0, expires: 0, from: c.id, to: a.to })
    return offer(s, c.id, a.to, p)
  }
  check(!s.wars.some((w) => enemies(w, c.id, target.id)), 'Countries at war')
  const r = s.relations.find(between(c.id, target.id))
  if (a.type === 'break') {
    check(r && r.kind !== 'Truce', 'No cancellable pact')
    truce(s, c.id, a.to, R.pactCooldown)
    s.offers = s.offers.filter(
      (t) => !(t.kind === 'Call' && [c.id, a.to].includes(t.from) && [c.id, a.to].includes(t.to))
    )
    note(s, target.id, c.name + ' ended your pact. Truce in effect.')
    return
  }
  if (a.type === 'trade') {
    check(a.give.resource !== a.want.resource, 'Choose different resources')
    check(c.stock[a.give.resource] >= a.give.amount, 'Insufficient trade resources')
    offer(s, c.id, a.to, {
      kind: 'Trade',
      give: { [a.give.resource]: a.give.amount },
      want: { [a.want.resource]: a.want.amount },
    })
  } else {
    check(!r, 'Existing relationship')
    offer(s, c.id, a.to, { kind: 'Pact', pact: a.pact })
  }
}
