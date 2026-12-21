import 'dotenv/config'
import { beforeAll, afterAll, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { io, type Socket } from 'socket.io-client'
import { type View, zones, provinces } from '../shared/model'
import { RULES as R, MIN, HOUR } from '../shared/config'
import { score, warPrice } from '../shared/rules'
import type { application } from '../server/http'
import type { Command } from '../shared/validation'
import type { PrismaClient } from '@prisma/client'
let server: Awaited<ReturnType<typeof application>>, db: PrismaClient
let now = 1800000000000,
  base = '',
  schema = ''
const sockets: Socket[] = []
async function start() {
  server = await (await import('../server/http')).application(() => now)
  await new Promise<void>((r) => server.http.listen(0, '127.0.0.1', r))
  base = 'http://127.0.0.1:' + (server.http.address() as { port: number }).port
}
const close = async () => {
  for (const s of sockets) s.disconnect()
  await server.io.close()
}
beforeAll(async () => {
  const url = new URL(process.env.TEST_DATABASE_URL || process.env.DATABASE_URL!)
  schema = 'qa_' + randomUUID().replaceAll('-', '')
  url.searchParams.set('schema', schema)
  process.env.DATABASE_URL = url.toString()
  process.env.REGISTRATION_INVITE_CODE = 'school'
  process.env.ADMIN_SETUP_CODE = 'setup'
  execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy'])
  execFileSync(process.execPath, ['--import', 'tsx', 'server/seed.ts'])
  db = (await import('../server/store')).db
  await start()
}, 60000)
afterAll(async () => {
  if (server) await close()
  if (db && /^qa_[a-f0-9]{32}$/.test(schema)) {
    await db.$executeRawUnsafe('DROP SCHEMA "' + schema + '" CASCADE')
    await db.$disconnect()
  }
})
const advance = async (ms: number) => {
  now += ms
  await server.tick()
}
class Player {
  cookie = ''
  version = 0
  constructor(public username: string) {}
  async request(path: string, body?: unknown, expected = 200) {
    const result = await fetch(base + '/api/' + path, {
      method: body ? 'POST' : 'GET',
      headers: { cookie: this.cookie, 'Content-Type': 'application/json', 'X-Sovereign': '1' },
      body: JSON.stringify(body),
    })
    const json = await result.json()
    expect(result.status, JSON.stringify(json).slice(0, 180)).toBe(expected)
    if (result.headers.get('set-cookie')) this.cookie = result.headers.get('set-cookie')!.split(';')[0]
    if (json.me) this.version = json.me.version
    return json
  }
  auth = { password: 'A test password', invite: 'school' }
  register(admin = false) {
    return this.request('register', {
      ...this.auth,
      username: this.username,
      adminCode: admin ? 'setup' : '',
    })
  }
  state(): Promise<View> {
    return this.request('state')
  }
  send(action: Command, expected = 200, key = randomUUID(), version = this.version): Promise<View> {
    return this.request('command', { key, version, action }, expected)
  }
  create(tag: string, name: string) {
    return this.send({ type: 'create', tag, name, flag: 0, capital: name + ' City', color: R.colors[0] })
  }
  async socket() {
    const socket = io(base, {
      extraHeaders: { cookie: this.cookie },
      transports: ['websocket'],
      reconnection: false,
    })
    sockets.push(socket)
    const snapshot = await new Promise<View>((ok, bad) =>
      socket.once('snapshot', ok).once('connect_error', bad)
    )
    return { socket, snapshot }
  }
}
const A = new Player('Atlas'),
  B = new Player('Birch'),
  C = new Player('Cedar')
const [[home], [enemy, border]] = zones
it('rejects unauthenticated snapshots and invalid invite codes', async () => {
  await A.request('state', undefined, 401)
  await A.request('register', { username: 'Atlas', password: 'password' }, 409)
})
it('registers three users and stores hashes only', async () => {
  await A.register(true)
  await B.register()
  await C.register()
  const users = await db.user.findMany()
  expect(users).toHaveLength(3)
  expect(users.every((u) => !u.passwordHash.includes(A.auth.password))).toBe(true)
  expect((await A.state()).user.admin).toBe(true)
})
it('rejects wrong passwords, logs in again and invalidates old cookie on logout', async () => {
  await A.request('logout', {})
  await A.request('state', undefined, 401)
  await A.request('login', { username: A.username, password: 'wrong pass' }, 409)
  await A.request('login', { username: A.username, password: A.auth.password })
})
it('checks admin role and registration toggle', async () => {
  await B.request('admin', undefined, 403)
  await A.request('admin', { type: 'registration', open: false })
  await C.request('register', { ...C.auth, username: 'Tester' }, 409)
  await A.request('admin', { type: 'registration', open: true })
})
it('rejects malformed commands, injected province IDs and cross-site writes', async () => {
  await A.request(
    'command',
    {
      key: randomUUID(),
      version: 0,
      action: {
        type: 'create',
        province: 1,
        name: 'Atlas',
        tag: 'AT',
        flag: 1,
        capital: 'Bard',
        color: R.colors[1],
      },
    },
    400
  )
  const r = await fetch(base + '/api/logout', { method: 'POST', headers: { cookie: A.cookie } })
  expect(r.status).toBe(403)
})
it('creates once under a double tap and pushes only public changes to B', async () => {
  const { socket, snapshot } = await B.socket()
  expect(snapshot.countries).toHaveLength(0)
  const pushed = new Promise<Partial<View>>((ok) => socket.once('patch', ok))
  const key = randomUUID(),
    action = {
      type: 'create',
      name: 'Atlas',
      tag: 'AT',
      flag: 2,
      color: R.colors[0],
      capital: 'Meridian',
    } as const
  await Promise.all([A.send(action, 200, key, 0), A.send(action, 200, key, 0)])
  const patch = await pushed
  expect(patch.countries).toHaveLength(1)
  expect(JSON.stringify(patch)).not.toContain('stock')
  await A.send(action, 409)
  expect(await db.country.count()).toBe(1)
})
it('rejects duplicate names and tags and allocates independent zones', async () => {
  const template = {
    type: 'create',
    name: 'atlas',
    tag: 'AX',
    capital: 'River',
    color: R.colors[1],
    flag: 2,
  } as const
  await B.send(template, 409)
  await B.send({ ...template, name: 'Forest', tag: 'AT' }, 409)
  await B.create('BI', 'Birch')
  await C.create('CE', 'Cedar')
  const a = await A.state()
  for (const c of a.countries) expect(a.land.filter((p) => p.owner === c.id)).toHaveLength(3)
  expect(new Set(a.countries.map((c) => c.capital)).size).toBe(3)
})
it('serializes two tab purchases and checks ownership', async () => {
  await B.send({ type: 'build', at: home, item: 'Farm' }, 409)
  const version = A.version
  const action = { type: 'build', at: home, item: 'Farm' } as const
  const responses = await Promise.all(
    [1, 2].map(() =>
      fetch(base + '/api/command', {
        method: 'POST',
        headers: { cookie: A.cookie, 'Content-Type': 'application/json', 'X-Sovereign': '1' },
        body: JSON.stringify({ action, key: randomUUID(), version }),
      })
    )
  )
  expect(responses.map((t) => t.status).sort()).toEqual([200, 409])
  const a = await A.state()
  expect(a.jobs).toHaveLength(1)
  expect(a.me!.stock.money).toBe(9770)
  await A.send({ type: 'build', at: home, item: 'Barracks' })
  await B.send({ type: 'build', at: enemy, item: 'Mill' })
  await B.send({ type: 'build', at: enemy, item: 'Barracks' })
})
it('reconciles two economies, queues and research with injected time', async () => {
  await advance(10 * MIN)
  const a = await A.state(),
    b = await B.state()
  expect(a.own[0].buildings).toEqual({ Farm: 1, Barracks: 1 })
  expect(a.me!.stock.food).toBeGreaterThan(b.me!.stock.food)
  expect(b.economy!.rates.steel).toBeGreaterThan(a.economy!.rates.steel)
  await A.send({ type: 'research', item: 'Military' })
  await A.send({ type: 'train', item: 'Mechanized', at: home }, 409)
  for (let i = 0; i < 4; i++) await A.send({ type: 'train', item: 'Infantry', at: home })
  await B.send({ type: 'train', item: 'Infantry', at: enemy })
  await advance(30 * MIN)
  const v = await A.state()
  expect(v.me!.tech.Military).toBe(1)
  expect(v.armies[0].units.Infantry).toBe(4)
  expect(v.me!.stock.manpower).toBeLessThan(800)
})
it('moves B to its frontier, claims a neutral province, founds a second city', async () => {
  const army = (await B.state()).armies[0]
  await B.send({ type: 'move', id: army.id, at: border })
  const at = provinces[home].adj.find((i) => !provinces[i].zone && provinces[border].adj.includes(i))!
  await A.send({ type: 'claim', at })
  await advance(R.claimTime)
  expect((await B.state()).armies[0].at).toBe(border)
  await A.send({ type: 'found', at, name: 'Aurora' })
  await advance(R.foundTime)
  expect((await A.state()).own).toHaveLength(2)
})
it('settles a trade exactly once', async () => {
  const before = await A.state()
  await A.send({
    type: 'trade',
    to: 2,
    give: { resource: 'steel', amount: 100 },
    want: { resource: 'money', amount: 500 },
  })
  const b = await B.state()
  const accept = { type: 'answer', id: b.offers[0].id, accept: true } as const
  const after = await B.send(accept)
  await B.send(accept, 409)
  expect(after.me!.stock.money).toBe(b.me!.stock.money - 500)
  expect((await A.state()).me!.stock.steel).toBe(before.me!.stock.steel - 100)
})
it('forms an alliance, respects protection and charges declaration cost', async () => {
  await A.send({ type: 'pact', to: 3, pact: 'Alliance' })
  await C.send({ type: 'answer', id: (await C.state()).offers[0].id, accept: true })
  const declare = { type: 'war', to: 2, goal: 'Border conquest' } as const
  await A.send(declare, 409)
  await advance(12 * HOUR)
  const before = await A.state(),
    v = await A.send(declare)
  expect(v.me!.stock.money).toBe(before.me!.stock.money - warPrice(v.land, [], now, 1, 2).money)
  expect(v.wars[0].status).toBe('MOBILIZING')
  expect(v.wars[0].activeAt).toBe(now + HOUR)
  const call = (await C.state()).offers[0]
  expect(call.kind).toBe('Call')
  await C.send({ type: 'answer', id: call.id, accept: true })
  expect((await C.state()).wars[0].participants).toHaveLength(3)
})
it('rejects invasion at 0 and 59 minutes, accepts at 60 exactly', async () => {
  const move = { type: 'move', id: (await A.state()).armies[0].id, at: enemy } as const
  for (const t of [0, 59 * MIN]) {
    await advance(t)
    expect(await A.send(move, 409)).toEqual({ error: 'MOBILIZATION NOT COMPLETE' })
  }
  await advance(MIN)
  const v = await A.send(move)
  expect(v.wars[0].status).toBe('ACTIVE')
  await advance(v.armies[0].move!.arrivesAt - now)
  expect((await B.state()).combats).toHaveLength(1)
})
it('resolves persistent battle, capital penalty, counterattack and score', async () => {
  const battle = (await B.state()).combats[0]
  await advance(battle.ends - now)
  let b = await B.state()
  expect(b.land[enemy]).toMatchObject({ owner: 2, occupier: 1 })
  expect(b.economy!.penalty).toBe(true)
  const prior = score(b.wars[0], b.land, b.cities, b.countries)
  expect(prior).toBeGreaterThanOrEqual(R.score.capital)
  await B.send({ type: 'move', id: b.armies[0].id, at: enemy })
  await advance(25 * MIN)
  b = await B.state()
  expect(score(b.wars[0], b.land, b.cities, b.countries)).toBeGreaterThan(prior)
})
it('rejects unrelated demands and permanently settles occupied frontier', async () => {
  const a = await A.state()
  const peace = {
    type: 'peace',
    to: 2,
    warId: a.wars[0].id,
    term: 'Transfer',
    province: border,
    concede: false,
  } as const
  await A.send(peace, 409)
  await A.send({ ...peace, province: enemy }, 409)
  await A.send({ type: 'move', id: a.armies[0].id, at: border })
  await advance(30 * MIN)
  await A.send(peace)
  const b = await B.send({ type: 'answer', id: (await B.state()).offers[0].id, accept: true })
  expect(b.land[border].owner).toBe(1)
  expect(b.land[enemy].occupier).toBeNull()
  expect(b.wars).toHaveLength(0)
  expect(b.economy!.penalty).toBe(false)
})
it('recreates server, reconnects clients and restores relational state', async () => {
  const prev = await A.state()
  await close()
  await start()
  const a = (await A.socket()).snapshot,
    b = (await B.socket()).snapshot
  expect(a.land).toEqual(prev.land)
  expect(a.me).toEqual(prev.me)
  expect(b.land[border].owner).toBe(1)
  expect(b.own).toHaveLength(1)
  expect(b.armies.every((t) => t.countryId === 2)).toBe(true)
  expect(await db.participant.count()).toBe(3)
  expect(await db.war.findFirst()).toMatchObject({ status: 'ENDED' })
})
it('suspends and revokes sessions, supports reactivation', async () => {
  const u = await db.user.findUniqueOrThrow({ where: { username: 'birch' } })
  await A.request('admin', { type: 'suspend', userId: u.id, suspended: true })
  await B.request('state', undefined, 401)
  await A.request('admin', { type: 'suspend', userId: u.id, suspended: false })
  await B.request('login', { username: B.username, password: B.auth.password })
})
it('persists moderator changes and audit entries without exposing hashes', async () => {
  await A.request('admin', { type: 'country', id: 2, name: 'Birch Isles' })
  await A.request('admin', { type: 'city', id: enemy, name: 'New Haven' })
  await A.request('admin', { type: 'reconcile' })
  const b = await B.state()
  expect(b.me!.name).toBe('Birch Isles')
  expect(b.own[0].name).toBe('New Haven')
  const admin = await A.request('admin')
  expect(JSON.stringify(admin)).not.toContain('passwordHash')
  expect(admin.audit[0].action).toContain('reconcile')
})
it('serializes independent stores against the same database revision', async () => {
  const { Store } = await import('../server/store')
  const { execute } = await import('../server/engine')
  const a = new Store(() => now),
    b = new Store(() => now)
  const u = await db.user.findUniqueOrThrow({ where: { username: 'atlas' } })
  await Promise.all([a.run(() => {}), b.run(() => {})])
  const send = (store: InstanceType<typeof Store>) =>
    store.run((s) => execute(s, u.id, { type: 'build', at: home, item: 'Lab' }))
  const prev = await A.state()
  await Promise.all([send(a), send(b)])
  const after = await A.state()
  expect(after.jobs.filter((j) => j.item === 'Lab').map((j) => j.level)).toEqual([1, 2])
  expect(prev.me!.stock.money - after.me!.stock.money).toBe(600)
})
it('rejects a stale duplicate settlement after reconnect and persists read state', async () => {
  const v = await A.send({ type: 'read' })
  expect(v.notes.length).toBeGreaterThan(0)
  expect((await A.state()).notes.every((n) => n.read)).toBe(true)
  await B.send({ type: 'answer', id: v.notes[0].id, accept: true }, 409)
})
it('gates development reset and preserves account records during a confirmed reset', async () => {
  const prior = process.env.NODE_ENV
  try {
    await A.request('admin', { type: 'reset', confirm: 'RESET DEVELOPMENT WORLD' }, 409)
    process.env.NODE_ENV = 'development'
    await A.request('admin', { type: 'reset', confirm: 'oops' }, 400)
    await A.request('admin', { type: 'reset', confirm: 'RESET DEVELOPMENT WORLD' })
    expect((await A.state()).countries).toHaveLength(0)
    expect(await db.user.count()).toBe(3)
    expect(await db.province.count({ where: { owner: null } })).toBe(144)
  } finally {
    process.env.NODE_ENV = prior
  }
})
