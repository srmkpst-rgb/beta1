import { DAY } from '../shared/config'
import { type World, type View } from '../shared/model'
import { accrue, affordableAt, check, create, economy, find, note, owned, step, supply } from './base'
import { finish, heads, jobs, launch } from './jobs'
import { arrive, order, resolve } from './combat'
import { diplomacy } from './diplomacy'
import type { Command } from '../shared/validation'

export function nextEvent(s: World) {
  let next = Infinity
  for (const j of s.jobs) if (j.finishesAt != null) next = Math.min(next, j.finishesAt)
  const yields = new Map<number, ReturnType<typeof economy>>()
  for (const j of heads(s)) {
    const c = find(s.countries.find((c) => c.id === j.countryId))
    const rates = yields.get(c.id) ?? economy(s, c)
    yields.set(c.id, rates)
    next = Math.min(next, affordableAt(s, c, j, rates))
  }
  for (const w of s.wars) if (w.status === 'MOBILIZING') next = Math.min(next, w.activeAt)
  for (const a of s.armies) if (a.move) next = Math.min(next, a.move.arrivesAt)
  for (const b of s.combats) next = Math.min(next, b.ends)
  for (const o of s.offers) next = Math.min(next, o.expires)
  for (const r of s.relations) if (r.until) next = Math.min(next, r.until)
  return next
}
// All mutations share one ordered timeline. Equal timestamps use the order below.
export function reconcile(s: World, now: number) {
  for (;;) {
    const next = nextEvent(s)
    const time = Math.max(s.clock, Math.min(next, now))
    for (const c of s.countries) accrue(c, economy(s, c), time)
    s.clock = time
    if (next > time) break
    for (const j of s.jobs
      .filter((j) => j.finishesAt != null && j.finishesAt <= time)
      .sort((a, b) => a.id - b.id))
      finish(s, j)
    for (const w of s.wars)
      if (w.status === 'MOBILIZING' && w.activeAt <= time) {
        w.status = 'ACTIVE'
        for (const t of w.participants) note(s, t.countryId, 'Mobilization complete. War active.')
      }
    for (const a of [...s.armies].sort((a, b) => a.id - b.id))
      if (a.move && a.move.arrivesAt <= time) arrive(s, a)
    for (const b of [...s.combats].sort((a, b) => a.id - b.id)) if (b.ends <= time) resolve(s, b)
    s.offers = s.offers.filter((o) => o.expires > time)
    s.relations = s.relations.filter((r) => !r.until || r.until > time)
    launch(s)
  }
}
export function execute(s: World, userId: string, a: Command) {
  if (a.type === 'create') {
    create(s, userId, a)
    return
  }
  const c = find(
    s.countries.find((c) => c.userId === userId),
    'Create country first'
  )
  c.lastSeen = s.clock
  switch (a.type) {
    case 'read':
      for (const n of s.notes) if (n.countryId === c.id) n.read = true
      break
    case 'tutorial':
      step(c, a.step)
      break
    case 'move':
    case 'split':
    case 'merge':
    case 'rename':
      order(s, c, a)
      break
    case 'war':
    case 'pact':
    case 'peace':
    case 'break':
    case 'answer':
    case 'trade':
      diplomacy(s, c, a)
      break
    default:
      jobs(s, c, a)
  }
  launch(s)
  c.version++
  check(
    Object.values(c.stock).every((v) => Number.isSafeInteger(v) && v >= 0),
    'Invalid balance'
  )
}
export type Identity = { id: string; username: string; display: string; role: string }
export function view(s: World, u: Identity, revision: number): View {
  const c = s.countries.find((c) => c.userId === u.id)
  const v: View = {
    revision,
    now: s.clock,
    user: { username: u.username, display: u.display, admin: u.role === 'ADMIN' },
    countries: s.countries.map(({ id, name, tag, color, capital, flag, protectedUntil }) => ({
      id,
      name,
      tag,
      color,
      capital,
      flag,
      protectedUntil,
    })),
    cities: s.cities.map(({ id, countryId, name, role }) => ({ id, countryId, name, role })),
    land: s.land,
    combats: s.combats,
    wars: s.wars.filter((w) => w.status !== 'ENDED'),
    relations: s.relations,
    recent: s.wars.filter((w) => w.status === 'ENDED' && w.attacker === c?.id && w.declared > s.clock - DAY),
    own: [],
    offers: [],
    armies: [],
    jobs: [],
    notes: [],
  }
  if (c) {
    const { userId: _id, ...me } = c
    v.me = me
    v.economy = economy(s, c)
    v.own = owned(s, c.id)
    v.offers = s.offers.filter((o) => o.to === c.id || o.from === c.id)
    v.armies = s.armies.filter((a) => a.countryId === c.id).map((a) => ({ ...a, supply: supply(s, a) }))
    v.jobs = s.jobs.filter((j) => j.countryId === c.id).sort((a, b) => a.order - b.order)
    v.notes = s.notes
      .filter((n) => n.countryId === c.id)
      .slice(-100)
      .reverse()
  }
  return v
}
