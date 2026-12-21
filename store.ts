import { PrismaClient, type Prisma } from '@prisma/client'
import { fresh, nameKey, check } from './base'
import { reconcile } from './engine'
import {
  type World,
  type Country,
  type Army,
  type Job,
  type War,
  type Combat,
  type Offer,
  type Stock,
  type Relation,
  type City,
} from '../shared/model'
import { createHash } from 'node:crypto'
import { provinces } from '../shared/model'
export const db = new PrismaClient()
type Tx = Prisma.TransactionClient
const json = (v: unknown) => JSON.parse(JSON.stringify(v)) as Prisma.InputJsonValue
const fingerprint = createHash('sha256').update(JSON.stringify(provinces)).digest('hex')
async function load(tx: Tx, serial: number, clock: bigint, open: boolean) {
  const s = fresh()
  Object.assign(s, { serial, clock: Number(clock), open })
  const asc = { orderBy: { id: 'asc' as const } }
  s.countries = (await tx.country.findMany({ ...asc, include: { balance: true } })).map((t) => ({
    ...(t.profile as unknown as Country),
    id: t.id,
    userId: t.userId,
    stock: t.balance!.stock as Stock,
    carry: t.balance!.carry as Stock,
    lastCalculatedAt: Number(t.balance!.lastCalculatedAt),
  }))
  s.land = await tx.province.findMany({
    ...asc,
    select: { id: true, owner: true, occupier: true, warId: true },
  })
  s.cities = (await tx.city.findMany(asc)) as City[]
  s.jobs = (await tx.job.findMany(asc)).map((t) => t.details as unknown as Job)
  s.armies = (await tx.army.findMany(asc)).map((t) => t.details as unknown as Army)
  s.offers = (await tx.offer.findMany(asc)).map((t) => t.details as unknown as Offer)
  s.wars = (await tx.war.findMany(asc)).map((t) => t.details as unknown as War)
  s.combats = (await tx.combat.findMany(asc)).map((t) => t.details as unknown as Combat)
  s.relations = (await tx.relation.findMany(asc)).map((t) => ({ ...t, until: Number(t.until) })) as Relation[]
  s.notes = (await tx.notification.findMany(asc)).map((t) => ({ ...t, at: Number(t.at) }))
  return s
}
function diff<T extends { id: number }>(old: T[], rows: T[]) {
  const before = new Map(old.map((t) => [t.id, t]))
  const now = new Set(rows.map((t) => t.id))
  const changed = rows.filter((t) => JSON.stringify(before.get(t.id)) !== JSON.stringify(t))
  return { changed, removed: old.filter((t) => !now.has(t.id)).map((t) => t.id) }
}
async function save(tx: Tx, old: World, s: World) {
  for (const c of diff(old.countries, s.countries).changed) {
    const { stock, carry, lastCalculatedAt, ...profile } = c
    const data = {
      id: c.id,
      userId: c.userId,
      nameKey: nameKey(c.name),
      tag: c.tag,
      capital: c.capital,
      profile: json(profile),
    }
    const prior = old.countries.find((t) => t.id === c.id)
    if (!prior || JSON.stringify({ ...prior, stock, carry, lastCalculatedAt }) !== JSON.stringify(c))
      await tx.country.upsert({ where: { id: c.id }, create: data, update: data })
    const bal = {
      id: c.id,
      stock: json(stock),
      carry: json(carry),
      lastCalculatedAt: BigInt(lastCalculatedAt),
    }
    await tx.balance.upsert({ where: { id: c.id }, create: bal, update: bal })
  }
  for (const w of diff(old.wars, s.wars).changed) {
    const data = { id: w.id, status: w.status, activeAt: BigInt(w.activeAt), details: json(w) }
    await tx.war.upsert({ where: { id: w.id }, create: data, update: data })
    await tx.participant.createMany({
      data: w.participants.map((p) => ({ ...p, warId: w.id })),
      skipDuplicates: true,
    })
  }
  for (const p of diff(old.land, s.land).changed) await tx.province.update({ where: { id: p.id }, data: p })
  for (const c of diff(old.cities, s.cities).changed) {
    const data = { ...c, buildings: json(c.buildings) }
    await tx.city.upsert({ where: { id: c.id }, create: data, update: data })
  }
  const jobs = diff(old.jobs, s.jobs),
    armies = diff(old.armies, s.armies),
    offers = diff(old.offers, s.offers),
    relations = diff(old.relations, s.relations),
    battles = diff(old.combats, s.combats),
    notes = diff(old.notes, s.notes)
  if (jobs.removed.length) await tx.job.deleteMany({ where: { id: { in: jobs.removed } } })
  if (armies.removed.length) await tx.army.deleteMany({ where: { id: { in: armies.removed } } })
  if (offers.removed.length) await tx.offer.deleteMany({ where: { id: { in: offers.removed } } })
  if (relations.removed.length) await tx.relation.deleteMany({ where: { id: { in: relations.removed } } })
  if (battles.removed.length) await tx.combat.deleteMany({ where: { id: { in: battles.removed } } })
  if (notes.removed.length) await tx.notification.deleteMany({ where: { id: { in: notes.removed } } })
  for (const j of jobs.changed) {
    const data = {
      id: j.id,
      countryId: j.countryId,
      kind: j.kind,
      lane: j.lane,
      finishesAt: j.finishesAt == null ? null : BigInt(j.finishesAt),
      details: json(j),
    }
    await tx.job.upsert({ where: { id: j.id }, create: data, update: data })
  }
  for (const a of armies.changed) {
    const data = {
      id: a.id,
      countryId: a.countryId,
      at: a.at,
      arrivesAt: a.move ? BigInt(a.move.arrivesAt) : null,
      details: json(a),
    }
    await tx.army.upsert({ where: { id: a.id }, create: data, update: data })
  }
  for (const o of offers.changed) {
    const data = { id: o.id, from: o.from, to: o.to, expires: BigInt(o.expires), details: json(o) }
    await tx.offer.upsert({ where: { id: o.id }, create: data, update: data })
  }
  for (const r of relations.changed) {
    const data = { ...r, until: BigInt(r.until) }
    await tx.relation.upsert({ where: { id: r.id }, create: data, update: data })
  }
  for (const b of battles.changed) {
    const data = { id: b.id, warId: b.warId, at: b.at, ends: BigInt(b.ends), details: json(b) }
    await tx.combat.upsert({ where: { id: b.id }, create: data, update: data })
  }
  for (const n of notes.changed) {
    const data = { ...n, at: BigInt(n.at) }
    await tx.notification.upsert({ where: { id: n.id }, create: data, update: { read: n.read } })
  }
}
export async function reset(tx: Tx, s: World) {
  check(process.env.NODE_ENV === 'development', 'Development only')
  await tx.province.updateMany({ data: { owner: null, occupier: null, warId: null } })
  await tx.combat.deleteMany()
  await tx.war.deleteMany()
  await tx.city.deleteMany()
  await tx.job.deleteMany()
  await tx.army.deleteMany()
  await tx.offer.deleteMany()
  await tx.relation.deleteMany()
  await tx.notification.deleteMany()
  await tx.country.deleteMany()
  await tx.receipt.deleteMany()
  Object.assign(s, fresh(), { clock: s.clock })
}
export class Store {
  current: World = fresh()
  revision = -1
  private tail = Promise.resolve()
  constructor(public now = Date.now) {}
  run<T>(fn: (s: World, tx: Tx) => Promise<T> | T) {
    const task = this.tail.then(async () => {
      const result = await db.$transaction(
        async (tx) => {
          const [row] = await tx.$queryRaw<
            { revision: number; serial: number; clock: bigint; open: boolean; fingerprint: string }[]
          >`SELECT * FROM "World" WHERE id=1 FOR UPDATE`
          check(row && row.fingerprint === fingerprint, 'Run seed or migrate geometry')
          const old =
            this.revision === row.revision ? this.current : await load(tx, row.serial, row.clock, row.open)
          const s = structuredClone(old)
          reconcile(s, this.now())
          const value = await fn(s, tx)
          await save(tx, old, s)
          const revision = row.revision + 1
          await tx.world.update({
            where: { id: 1 },
            data: { revision, clock: BigInt(s.clock), open: s.open, serial: s.serial },
          })
          return { s, revision, value }
        },
        { timeout: 30000, maxWait: 10000 }
      )
      this.current = result.s
      this.revision = result.revision
      return result
    })
    this.tail = task.then(
      () => {},
      () => {}
    )
    return task
  }
}
