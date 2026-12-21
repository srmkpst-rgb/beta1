import express, { type Request, type Response, type NextFunction } from 'express'
import helmet from 'helmet'
import { rateLimit } from 'express-rate-limit'
import { parse } from 'cookie'
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { createServer } from 'node:http'
import { Server } from 'socket.io'
import { resolve } from 'node:path'
import { ZodError } from 'zod'
import { auth, envelope, adminCommand } from '../shared/validation'
import { DAY, MIN } from '../shared/config'
import type { View } from '../shared/model'
import { db, Store, reset } from './store'
import { execute, nextEvent, view, type Identity } from './engine'
import { GameError, find, check, nameKey } from './base'

const digest = (s: string) => createHash('sha256').update(s).digest('hex')
const matches = (s: string, t: string) => timingSafeEqual(Buffer.from(digest(s)), Buffer.from(digest(t)))
const derive = (password: string, salt: string) =>
  new Promise<string>((ok, bad) =>
    scrypt(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }, (e, k) =>
      e ? bad(e) : ok(k.toString('hex'))
    )
  )
const lifetime = 14 * DAY
const unique = { id: true, username: true, display: true, role: true, suspended: true }
function limiter(limit: number, minutes = 1) {
  return rateLimit({
    windowMs: minutes * MIN,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Too many requests. Try again later.' },
  })
}
export async function application(now = Date.now) {
  const store = new Store(now)
  await store.run(() => {})
  const app = express(),
    http = createServer(app)
  const production = process.env.NODE_ENV === 'production',
    cookie = production ? '__Host-sov' : 'sov'
  const hash = (raw?: string) => digest(parse(raw ?? '')[cookie] ?? '')
  const io = new Server(http, {
    serveClient: false,
    maxHttpBufferSize: 4096,
    allowRequest: (req, cb) => {
      const origin = req.headers.origin
      cb(null, !origin || origin === (production ? 'https://' : 'http://') + req.headers.host)
    },
  })
  const identity = async (raw?: string) => {
    const t = await db.session.findUnique({
      where: { hash: hash(raw) },
      include: { user: { select: unique } },
    })
    if (t && t.expires.getTime() > Date.now() && !t.user.suspended)
      return { user: t.user, expires: t.expires.getTime() }
  }
  io.use(async (socket, next) => {
    try {
      const auth = await identity(socket.handshake.headers.cookie)
      if (!auth) return next(Error('Sign in required'))
      socket.data = { ...auth, hash: hash(socket.handshake.headers.cookie) }
      next()
    } catch {
      next(Error('Connection unavailable'))
    }
  })
  function publish() {
    const cache = new Map<string, View>()
    for (const socket of io.sockets.sockets.values()) {
      const user: Identity = socket.data.user
      if (socket.data.expires <= Date.now()) {
        socket.disconnect(true)
        continue
      }
      const v = cache.get(user.id) ?? view(store.current, user, store.revision)
      cache.set(user.id, v)
      const last: View | undefined = socket.data.last
      const delta: Record<string, unknown> = {}
      for (const key of Object.keys(v) as (keyof View)[])
        if (!last || JSON.stringify(v[key]) !== JSON.stringify(last[key])) delta[key] = v[key]
      if (last?.me && !v.me) {
        delta.me = null
        delta.economy = null
      }
      socket.emit(last ? 'patch' : 'snapshot', delta)
      socket.data.last = v
    }
  }
  const presence = () =>
    new Set(
      [...io.sockets.sockets.values()].filter((t) => t.data.expires > Date.now()).map((t) => t.data.user.id)
    )
  async function tick() {
    const online = presence()
    await store.run((s) => {
      for (const c of s.countries) if (online.has(c.userId)) c.lastSeen = s.clock
    })
    publish()
  }
  let busy = false,
    nextHeartbeat = 0
  const timer = setInterval(async () => {
    if (busy) return
    busy = true
    try {
      if (now() >= nextEvent(store.current) || (now() >= nextHeartbeat && io.engine.clientsCount)) {
        await tick()
        nextHeartbeat = now() + MIN
      }
    } catch (e) {
      console.error('Reconciliation failed', e)
    } finally {
      busy = false
    }
  }, 1000)
  timer.unref()
  http.once('close', () => clearInterval(timer))
  io.on('connection', (socket) => {
    socket.on('disconnect', () => {
      if (!http.listening || presence().has(socket.data.user.id)) return
      void store
        .run((s) => {
          const c = s.countries.find((t) => t.userId === socket.data.user.id)
          if (c) c.lastSeen = s.clock
        })
        .then(() => publish())
        .catch(() => console.error('Could not record departure'))
    })
    tick().catch(() => socket.disconnect(true))
  })
  app.set('trust proxy', 1)
  app.disable('x-powered-by')
  app.use(
    helmet({
      strictTransportSecurity: production ? undefined : false,
      contentSecurityPolicy: {
        directives: {
          'upgrade-insecure-requests': production ? [] : null,
          'connect-src': ["'self'", 'wss:', ...(production ? [] : ['ws:'])],
          'script-src': ["'self'"],
          'frame-ancestors': ["'none'"],
        },
      },
    })
  )
  app.use(
    '/api',
    (req, res, next) => {
      res.set('Cache-Control', 'no-store')
      if (
        req.method !== 'GET' &&
        (!req.is('application/json') ||
          req.get('x-sovereign') !== '1' ||
          (req.get('origin') &&
            req.get('origin') !== (production ? 'https://' : 'http://') + req.get('host')))
      ) {
        res.status(403).json({ error: 'Invalid request origin' })
        return
      }
      next()
    },
    express.json({ limit: '12kb' })
  )
  app.get('/api/health', async (_req, res) => {
    await db.$queryRaw`SELECT 1`
    res.json({ ok: true })
  })
  app.get('/api/setup', (_req, res) =>
    res.json({ open: store.current.open, invite: !!process.env.REGISTRATION_INVITE_CODE })
  )
  const loginLimit = limiter(50, 10),
    registerLimit = limiter(35, 30)
  for (const action of ['login', 'register']) {
    app.post('/api/' + action, action === 'login' ? loginLimit : registerLimit, async (req, res) => {
      const body = auth.parse(req.body)
      let id: string
      if (action === 'register') {
        const code = process.env.REGISTRATION_INVITE_CODE,
          setup = process.env.ADMIN_SETUP_CODE
        check(!code || matches(body.invite ?? '', code), 'Invalid invite code')
        const admin = !!body.adminCode
        check(!admin || (setup && matches(body.adminCode!, setup)), 'Invalid administrator code')
        const salt = randomBytes(16).toString('hex'),
          passwordHash = salt + ':' + (await derive(body.password, salt))
        id = (
          await store.run(async (s, tx) => {
            check(s.open, 'Registration closed')
            if (admin)
              check(!(await tx.user.count({ where: { role: 'ADMIN' } })), 'Administrator already set')
            check(!(await tx.user.findUnique({ where: { username: body.username } })), 'Username taken')
            return (
              await tx.user.create({
                data: {
                  username: body.username,
                  display: body.display || body.username,
                  passwordHash,
                  role: admin ? 'ADMIN' : 'PLAYER',
                },
              })
            ).id
          })
        ).value
      } else {
        const u = await db.user.findUnique({ where: { username: body.username } })
        const [salt, expected] = (u?.passwordHash ?? 'unknown:invalid').split(':')
        const valid = matches(await derive(body.password, salt), expected)
        check(u && valid && !u.suspended, 'Invalid credentials or suspended')
        id = u.id
      }
      const token = randomBytes(32).toString('hex')
      await db.session.deleteMany({
        where: { OR: [{ expires: { lte: new Date() } }, { hash: hash(req.headers.cookie) }] },
      })
      for (const client of io.sockets.sockets.values())
        if (client.data.hash === hash(req.headers.cookie)) client.disconnect(true)
      await db.session.create({
        data: { hash: digest(token), userId: id, expires: new Date(Date.now() + lifetime) },
      })
      res
        .cookie(cookie, token, {
          sameSite: 'strict',
          secure: production,
          httpOnly: true,
          maxAge: lifetime,
          path: '/',
        })
        .json({ ok: true })
    })
  }
  app.use('/api', limiter(200), async (req, res, next) => {
    const session = await identity(req.headers.cookie)
    if (!session) {
      res.status(401).json({ error: 'Sign in required' })
      return
    }
    res.locals.user = session.user
    next()
  })
  app.post('/api/logout', async (req, res) => {
    const key = hash(req.headers.cookie)
    await db.session.deleteMany({ where: { hash: key } })
    for (const t of io.sockets.sockets.values()) if (t.data.hash === key) t.disconnect(true)
    res.clearCookie(cookie, { secure: production, path: '/' }).json({ ok: true })
  })
  app.get('/api/state', async (_req, res) => {
    const user: Identity = res.locals.user
    const { s, revision } = await store.run((s) => {
      const c = s.countries.find((c) => c.userId === user.id)
      if (c) c.lastSeen = s.clock
    })
    res.json(view(s, user, revision))
    publish()
  })
  app.post('/api/command', limiter(95), async (req, res) => {
    const user: Identity = res.locals.user
    const { key, version, action } = envelope.parse(req.body)
    const { s, revision } = await store.run(async (s, tx) => {
      check(
        await tx.session.findFirst({
          where: {
            hash: hash(req.headers.cookie),
            userId: user.id,
            user: { suspended: false },
            expires: { gt: new Date() },
          },
        }),
        'Session expired'
      )
      const existing = await tx.receipt.findUnique({ where: { key } })
      if (existing) {
        check(existing.userId === user.id, 'Invalid receipt')
        return
      }
      check(
        (s.countries.find((c) => c.userId === user.id)?.version ?? 0) === version,
        'State changed. Refresh and retry'
      )
      execute(s, user.id, action)
      await tx.receipt.create({ data: { key, userId: user.id } })
    })
    res.json(view(s, user, revision))
    publish()
  })
  app.use('/api/admin', (_req, res, next) => {
    if (res.locals.user.role !== 'ADMIN') {
      res.status(403).json({ error: 'Administrator only' })
      return
    }
    next()
  })
  app.get('/api/admin', async (_req, res) => {
    const users = await db.user.findMany({ select: { ...unique, country: { select: { id: true } } } })
    const audit = await db.adminAuditLog.findMany({
      orderBy: { id: 'desc' },
      take: 50,
      select: { action: true, createdAt: true },
    })
    const s = store.current
    res.json({
      users: users.map(({ country, ...u }) => ({ ...u, countryId: country?.id })),
      open: s.open,
      development: process.env.NODE_ENV === 'development',
      events: s.notes.slice(-100).reverse(),
      jobs: s.jobs.length,
      audit,
    })
  })
  app.post('/api/admin', async (req, res) => {
    const a = adminCommand.parse(req.body),
      user: Identity = res.locals.user
    await store.run(async (s, tx) => {
      if (a.type === 'suspend') {
        check(a.userId !== user.id, 'Cannot suspend yourself')
        check(await tx.user.findUnique({ where: { id: a.userId } }))
        await tx.user.update({ where: { id: a.userId }, data: { suspended: a.suspended } })
        if (a.suspended) await tx.session.deleteMany({ where: { userId: a.userId } })
      }
      if (a.type === 'registration') s.open = a.open
      if (a.type === 'country') {
        check(!s.countries.some((c) => c.id !== a.id && nameKey(c.name) === nameKey(a.name)), 'Name taken')
        find(s.countries.find((c) => c.id === a.id)).name = a.name
      }
      if (a.type === 'city') find(s.cities.find((c) => c.id === a.id)).name = a.name
      if (a.type === 'reset') await reset(tx, s)
      await tx.adminAuditLog.create({ data: { userId: user.id, action: JSON.stringify(a) } })
    })
    if (a.type === 'suspend' && a.suspended)
      for (const t of io.sockets.sockets.values()) if (t.data.user.id === a.userId) t.disconnect(true)
    res.json({ ok: true })
    publish()
  })
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' })
  })
  const root = resolve(process.cwd(), 'dist/public')
  app.use(express.static(root))
  app.get('/{*route}', (req, res) => {
    if (req.path.includes('.')) {
      res.sendStatus(404)
      return
    }
    res.sendFile(resolve(root, 'index.html'))
  })
  app.use((e: Error, _req: Request, res: Response, _next: NextFunction) => {
    if (e instanceof GameError) {
      res.status(409).json({ error: e.message })
      return
    }
    if (e instanceof ZodError || e instanceof SyntaxError || ('status' in e && e.status === 413)) {
      res.status(400).json({ error: 'Invalid input. Check names, lengths and values.' })
      return
    }
    console.error('Request failed', e.name)
    res.status(500).json({ error: 'Unable to complete request' })
  })
  return { http, io, store, tick }
}
