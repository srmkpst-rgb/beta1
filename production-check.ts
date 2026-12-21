// Run after npm run build against a local test database. Uses a fresh schema.
import 'dotenv/config'
import { createServer } from 'node:https'
import { request } from 'node:http'
import { connect, createServer as reserve, type AddressInfo } from 'node:net'
import { readFileSync, mkdirSync } from 'node:fs'
import { execFileSync, spawn, type ChildProcess } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { io } from 'socket.io-client'
import { PrismaClient } from '@prisma/client'
import { RULES } from '../shared/config'
import type { View } from '../shared/model'
const url = new URL(process.env.TEST_DATABASE_URL || process.env.DATABASE_URL!)
assert(['127.0.0.1', 'localhost'].includes(url.hostname), 'Local test database required')
const schema = 'prodcheck_' + randomUUID().replaceAll('-', '')
url.searchParams.set('schema', schema)
const db = new PrismaClient({ datasourceUrl: url.toString() })
const probe = reserve()
probe.listen(0, '127.0.0.1')
await once(probe, 'listening')
const port = (probe.address() as AddressInfo).port
await new Promise<void>((resolve) => probe.close(() => resolve()))
const env = {
  ...process.env,
  NODE_ENV: 'production',
  PORT: String(port),
  DATABASE_URL: url.toString(),
  ADMIN_SETUP_CODE: randomUUID(),
  REGISTRATION_INVITE_CODE: randomUUID(),
}
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'
let endpoint = ''
const upstream = 'http://127.0.0.1:' + port
mkdirSync('.qa', { recursive: true })
execFileSync(
  'openssl',
  [
    'req',
    '-newkey',
    'rsa:2048',
    '-x509',
    '-nodes',
    '-days',
    '1',
    '-subj',
    '/CN=localhost',
    '-keyout',
    '.qa/key.pem',
    '-out',
    '.qa/cert.pem',
  ],
  { stdio: 'ignore' }
)
const proxy = createServer(
  { key: readFileSync('.qa/key.pem'), cert: readFileSync('.qa/cert.pem') },
  (req, res) => {
    const r = request(upstream + req.url, { headers: req.headers, method: req.method }, (response) => {
      res.writeHead(response.statusCode!, response.headers)
      response.pipe(res)
    })
    r.on('error', () => {
      res.writeHead(502)
      res.end()
    })
    req.pipe(r)
  }
)
proxy.on('upgrade', (req, stream, head) => {
  const socket = connect(port, '127.0.0.1', () => {
    socket.write(
      'GET ' +
        req.url +
        ' HTTP/1.1\r\n' +
        Object.entries(req.headers)
          .map(([k, v]) => k + ': ' + v)
          .join('\r\n') +
        '\r\n\r\n'
    )
    socket.write(head)
    socket.pipe(stream)
    stream.pipe(socket)
  })
  stream.on('error', () => socket.destroy())
  socket.on('error', () => stream.destroy())
})
let child: ChildProcess | undefined
function preDeploy() {
  execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy'], {
    env,
    stdio: 'inherit',
  })
  execFileSync(npm, ['run', 'seed:prod'], { env, stdio: 'inherit' })
}
async function boot() {
  child = spawn(npm, ['start'], { env, stdio: 'inherit', detached: true })
  for (let i = 0; i < 80; i++) {
    if (child.exitCode != null) throw Error('Process exited during startup')
    if (
      await fetch(upstream + '/api/health')
        .then((r) => r.ok)
        .catch(() => false)
    )
      return
    await delay(125)
  }
  throw Error('Server did not start')
}
async function stop() {
  if (!child?.pid || child.exitCode !== null) return
  const done = once(child, 'exit')
  process.kill(-child.pid, 'SIGTERM')
  await done
  child = undefined
  await delay(350)
}
async function snapshot(cookie: string) {
  const s = io(endpoint, {
    extraHeaders: { cookie, origin: endpoint },
    rejectUnauthorized: false,
    transports: ['websocket'],
    reconnection: false,
    timeout: 5000,
  })
  try {
    return await new Promise<View>((ok, bad) => s.once('snapshot', ok).once('connect_error', bad))
  } finally {
    s.disconnect()
  }
}
try {
  preDeploy()
  await boot()
  proxy.listen(0, '127.0.0.1')
  await once(proxy, 'listening')
  endpoint = 'https://127.0.0.1:' + (proxy.address() as AddressInfo).port
  const { request: playwright } = await import('playwright')
  const browser = await playwright.newContext({
    baseURL: endpoint,
    ignoreHTTPSErrors: true,
    extraHTTPHeaders: { Origin: endpoint, 'X-Sovereign': '1' },
  })
  for (const path of ['/', '/login', '/game', '/game', '/game/cities']) {
    const res = await browser.get(path)
    assert.equal(res.status(), 200)
    const page = await res.text()
    assert(page.includes('id="root"'))
    for (const [, asset] of page.matchAll(/(?:src|href)="(\/[^"]+)"/g))
      assert.equal((await browser.get(asset)).status(), 200)
  }
  assert.equal((await browser.get('/api/state')).status(), 401)
  const auth = await browser.post('/api/register', {
    data: {
      username: 'Verifier',
      password: randomUUID(),
      adminCode: env.ADMIN_SETUP_CODE,
      invite: env.REGISTRATION_INVITE_CODE,
    },
  })
  assert.equal(auth.status(), 200)
  const set = auth.headers()['set-cookie']
  for (const part of ['Secure', 'HttpOnly', 'SameSite=Strict', '__Host-sov=']) assert(set.includes(part))
  const cookie = set.split(';')[0]
  const command = (version: number, action: unknown) =>
    browser.post('/api/command', { data: { key: randomUUID(), version, action } })
  const initial = await command(0, {
    type: 'create',
    name: 'Test Dominion',
    capital: 'Southgate',
    tag: 'TST',
    color: RULES.colors[1],
    flag: 4,
  })
  assert.equal(initial.status(), 200)
  const before = await snapshot(cookie)
  const job = await command(1, { type: 'build', at: before.me!.capital, item: 'Grid' })
  assert.equal(job.status(), 200)
  const denied = await browser.post('/api/admin', {
    data: { type: 'reset', confirm: 'RESET DEVELOPMENT WORLD' },
  })
  assert.equal(denied.status(), 409)
  assert.equal((await browser.get('/api/missing')).status(), 404)
  await stop()
  preDeploy()
  await boot()
  const after = await snapshot(cookie)
  assert.equal(after.me?.name, 'Test Dominion')
  assert.equal(after.jobs[0].item, 'Grid')
  assert.equal(after.jobs[0].finishesAt, (await job.json()).jobs[0].finishesAt)
  assert.equal(after.land.filter((t) => t.owner === after.me?.id).length, 3)
  assert.equal((await browser.get('/api/state')).status(), 200)
  await browser.dispose()
  console.log(
    'PASS • packaged assets, TLS proxy, API, cookie, WebSocket, production reset denial, migration replay, cross-process restoration'
  )
} finally {
  await stop()
  proxy.close()
  if (/^prodcheck_[0-9a-f]{32}$/.test(schema))
    await db.$executeRawUnsafe('DROP SCHEMA IF EXISTS "' + schema + '" CASCADE')
  await db.$disconnect()
}
