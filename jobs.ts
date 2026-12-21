import {
  RULES as R,
  buildingCost,
  techCost,
  techs,
  units,
  type Unit,
  type Building,
  type Branch,
  type Cost,
} from '../shared/config'
import { type World, type Country, type Job, provinces } from '../shared/model'
import { canPay, claimPrice, count, duration } from '../shared/rules'
import { check, find, owned, occupied, pay, cityAt, createCity, country, mine, note, step } from './base'
import type { Command } from '../shared/validation'
export const lane = (s: World, key: string) =>
  s.jobs.filter((j) => j.lane === key).sort((a, b) => a.order - b.order)
export function heads(s: World) {
  const first = new Map<string, Job>()
  for (const j of s.jobs) if ((first.get(j.lane)?.order ?? Infinity) > j.order) first.set(j.lane, j)
  return [...first.values()]
    .filter((j) => j.startedAt == null && (j.kind === 'research' || !s.land[j.at].occupier))
    .sort((a, b) => a.id - b.id)
}
export function launch(s: World) {
  for (const j of heads(s)) {
    const c = country(s, j.countryId)
    if (!canPay(c.stock, j.cost)) continue
    pay(c, j.cost)
    j.startedAt = s.clock
    j.finishesAt =
      s.clock +
      duration(
        j.kind,
        j.level,
        j.item,
        cityAt(s, j.at),
        c.capital === j.at,
        c.tech,
        owned(s, c.id).filter((t) => !s.land[t.id].occupier),
        occupied(s, c)
      )
  }
}
export function finish(s: World, j: Job) {
  s.jobs = s.jobs.filter((a) => a.id !== j.id)
  const c = country(s, j.countryId),
    at = j.at
  switch (j.kind) {
    case 'claim':
      check(!s.land[at].owner)
      s.land[at].owner = c.id
      note(s, c.id, provinces[at].name + ' claimed.')
      break
    case 'found':
      createCity(s, c, at, j.item)
      break
    case 'research':
      c.tech[j.item as Branch] = j.level
      note(s, c.id, techs[j.item as Branch][j.level - 1] + ' researched.')
      break
    case 'build': {
      const city = find(cityAt(s, at))
      city.buildings[j.item as Building] = j.level
      if (j.item === 'Roads') city.population += R.residentsPerRoad
      note(s, c.id, city.name + ' • ' + j.item + ' Lv' + j.level + ' completed.')
      break
    }
    case 'train': {
      const t = j.item as Unit
      const destination = s.land[at].occupier ? s.land.find((p) => p.owner === c.id && !p.occupier)?.id : at
      if (destination == null) {
        note(s, c.id, t + ' could not deploy. Manpower returned.')
        c.stock.manpower += units[t].cost.manpower
        break
      }
      const battle = s.combats.find((b) => b.at === destination)?.id ?? null
      let a = s.armies.find(
        (a) =>
          a.countryId === c.id &&
          a.at === destination &&
          !a.move &&
          a.battle === battle &&
          count(a) < R.stackLimit
      )
      if (!a) {
        a = {
          id: ++s.serial,
          countryId: c.id,
          name:
            find(cityAt(s, at)).name + ' Guard ' + (s.armies.filter((a) => a.countryId === c.id).length + 1),
          at: destination,
          move: null,
          battle,
          org: 100,
          restedAt: 0,
          units: {},
        }
        s.armies.push(a)
      }
      a.units[t] = (a.units[t] ?? 0) + 1
      note(s, c.id, t + ' joined ' + a.name + '.')
      break
    }
  }
}
export function jobs(s: World, c: Country, a: Command) {
  const add = (kind: Job['kind'], at: number, item: string, level: number, cost: Cost, key: string) => {
    const q = lane(s, key)
    check(q.length < R.queue, 'Queue full')
    const id = ++s.serial
    s.jobs.push({
      id,
      order: id,
      at,
      kind,
      lane: key,
      countryId: c.id,
      item,
      level,
      cost,
      startedAt: null,
      finishesAt: null,
    })
    launch(s)
  }
  switch (a.type) {
    case 'claim': {
      const p = provinces[a.at]
      check(!s.land[a.at].owner && !p.zone, 'Owned or reserved province')
      check(
        p.adj.some((i) => s.land[i].owner === c.id && !s.land[i].occupier),
        'Province not adjacent'
      )
      check(
        !s.jobs.some((j) => j.kind === 'claim' && (j.at === a.at || j.countryId === c.id)),
        'Claim in progress'
      )
      const cost = claimPrice(s.land, c.id)
      check(canPay(c.stock, cost), 'Insufficient claim resources')
      add('claim', a.at, p.name, 1, cost, 'claim' + c.id)
      step(c, 'claim')
      break
    }
    case 'found':
      check(s.land[a.at].owner === c.id && !s.land[a.at].occupier, 'Not your province')
      check(
        !cityAt(s, a.at) && !s.jobs.some((j) => j.kind === 'found' && j.at === a.at),
        'City already present or planned'
      )
      check(canPay(c.stock, R.founding), 'Insufficient founding resources')
      add('found', a.at, a.name, 1, R.founding, 'found' + a.at)
      break
    case 'build': {
      const city = mine(s, c, a.at),
        key = 'build' + a.at
      const l = (city.buildings[a.item] ?? 0) + 1 + lane(s, key).filter((j) => j.item === a.item).length
      check(l <= R.buildMinutes.length, 'Max level')
      add('build', a.at, a.item, l, buildingCost(a.item, l), key)
      step(c, a.item)
      break
    }
    case 'specialize': {
      const city = mine(s, c, a.at)
      check(city.role !== a.role, 'Already specialized')
      pay(c, R.specialtyCost)
      city.role = a.role
      break
    }
    case 'train': {
      const city = mine(s, c, a.at),
        u = units[a.item]
      check(city.buildings[u.building], 'Requires ' + u.building)
      check(c.tech.Military >= u.tech, 'Military research required')
      add('train', a.at, a.item, 1, u.cost, 'train' + a.at + ':' + u.building)
      step(c, 'train')
      break
    }
    case 'research': {
      const level = c.tech[a.item] + 1,
        active = s.jobs.filter((j) => j.countryId === c.id && j.kind === 'research')
      const slots = owned(s, c.id).some(
        (t) => !s.land[t.id].occupier && (t.buildings.Lab ?? 0) >= R.secondSlot
      )
        ? 2
        : 1
      check(active.length < slots, 'Research slots full')
      check(!active.some((j) => j.item === a.item) && level <= techs[a.item].length, 'Technology unavailable')
      check(canPay(c.stock, techCost(level)), 'Insufficient research resources')
      add('research', c.capital, a.item, level, techCost(level), 'research' + c.id + a.item)
      step(c, 'research')
      break
    }
    case 'cancel':
    case 'promote': {
      const job = find(
        s.jobs.find((j) => j.id === a.id && j.countryId === c.id),
        'Not your job'
      )
      check(job.startedAt == null, 'Already started')
      const q = lane(s, job.lane)
      if (a.type === 'cancel') {
        s.jobs = s.jobs.filter((j) => j !== job)
        if (job.kind === 'build')
          for (const j of q)
            if (j.item === job.item && j.level > job.level) {
              j.level--
              j.cost = buildingCost(j.item as Building, j.level)
            }
      } else {
        const prior = q[q.indexOf(job) - 1]
        check(prior && prior.startedAt == null && prior.item !== job.item, 'Cannot reorder')
        ;[prior.order, job.order] = [job.order, prior.order]
      }
      break
    }
    default:
      check(false, 'Unknown order')
  }
}
