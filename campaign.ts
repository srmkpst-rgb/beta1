import 'dotenv/config'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync } from 'node:fs'
import { chromium, request, type Page } from 'playwright'
import assert from 'node:assert/strict'
import { RULES, MIN, HOUR } from '../shared/config'
import { zones, type View } from '../shared/model'
import type { Command } from '../shared/validation'
const source = new URL(process.env.TEST_DATABASE_URL || process.env.DATABASE_URL!)
assert(['localhost', '127.0.0.1'].includes(source.hostname))
const schema = 'campaign_' + randomUUID().replaceAll('-', '')
source.searchParams.set('schema', schema)
Object.assign(process.env, {
  NODE_ENV: 'test',
  DATABASE_URL: source.toString(),
  REGISTRATION_INVITE_CODE: '',
  ADMIN_SETUP_CODE: '',
})
execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy'])
execFileSync(process.execPath, ['--import', 'tsx', 'server/seed.ts'])
const { application } = await import('../server/http')
const { db } = await import('../server/store')
let now = Date.now()
const app = await application(() => now)
await new Promise<void>((ok) => app.http.listen(0, '127.0.0.1', ok))
const baseURL = 'http://127.0.0.1:' + (app.http.address() as { port: number }).port
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
})
const errors: string[] = []
const password = randomUUID()
const names = [
  'Aurelian League',
  'Vesper',
  'Valedon',
  'Sylvan Court',
  'Orison',
  'Tirren',
  'Caelia',
  'The West Reach',
  'Selene',
  'Ostel',
  'Eidora',
  'Istral',
  'Alder Union',
  'Maren',
  'Riven',
  'Sola',
  'Lysander',
  'Lunara',
  'Brann',
  'Valcrest',
  'Ashen March',
  'Myr',
  'Caldor',
  'Arden',
]
const capitals = [
  'Highmere',
  'Stonehaven',
  'Sunspire',
  'Verdance',
  'Aster',
  'Driftport',
  'Frostgate',
  'Keel',
  'Ember',
  'Fallow',
  'Hazel',
  'Oarbridge',
  'Almond',
  'Opal',
  'Flint',
  'Rosehill',
  'Ochre',
  'Marble',
  'Juniper',
  'Tide',
  'Wren',
  'Seabird',
  'Kite',
  'Spring',
]
const tags = [
  'AUR',
  'VES',
  'VAL',
  'SYL',
  'ORI',
  'TIR',
  'CAE',
  'WES',
  'SEL',
  'OST',
  'EID',
  'IST',
  'ALD',
  'MAR',
  'RIV',
  'SOL',
  'LYS',
  'LUN',
  'BRA',
  'VCR',
  'ASH',
  'MYR',
  'CAL',
  'ARD',
]
mkdirSync('.qa', { recursive: true })
async function country(i: number) {
  const api = await request.newContext({ baseURL, extraHTTPHeaders: { 'X-Sovereign': '1' } })
  const username = 'sample' + i
  const result = await api.post('/api/register', { data: { username, password } })
  assert(result.ok(), await result.text())
  let version = 0
  async function send(action: Command) {
    const result = await api.post('/api/command', { data: { key: randomUUID(), version, action } })
    assert(result.ok(), await result.text())
    const v = (await result.json()) as View
    version = v.me!.version
    return v
  }
  const v = await send({
    type: 'create',
    name: names[i],
    tag: tags[i],
    capital: capitals[i],
    color: RULES.colors[i % RULES.colors.length],
    flag: i % 6,
  })
  assert.equal(v.me!.capital, zones[i][0])
  const at = zones[i][0]
  if (i < 3) {
    await send({ type: 'build', item: 'Barracks', at })
    await send({ type: 'build', item: 'Grid', at })
    await send({ type: 'build', item: 'Factory', at })
  }
  await api.dispose()
}
async function enter(i: number, width: number, height: number) {
  const page = await browser.newPage({ baseURL, hasTouch: true, viewport: { width, height } })
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(6000)
  await page.goto('/login')
  await page.locator('[name=username]').fill('sample' + i)
  await page.locator('[name=password]').fill(password)
  await click(page, 'Enter world')
  await page.locator('.identity .online').waitFor({ state: 'attached' })
  return page
}
function click(p: Page, name: string) {
  return p.getByRole('button', { name, exact: true }).first().click()
}
async function shot(p: Page, name: string) {
  await p
    .locator('.toast')
    .first()
    .click({ timeout: 350 })
    .catch(() => {})
  await p.waitForTimeout(300)
  await p.screenshot({ path: '.qa/campaign-' + name + '.png' })
}
async function advance(ms: number) {
  now += ms
  await app.tick()
}
async function order(p: Page, name: string) {
  const result = p.waitForResponse((r) => r.url().endsWith('/api/command'))
  await click(p, name)
  const response = await result
  assert(response.ok(), await response.text())
  return (await response.json()) as View
}
try {
  for (let i = 0; i < 24; i++) await country(i)
  await advance(13 * HOUR)
  const a = await enter(0, 1440, 900),
    b = await enter(1, 390, 844)
  await click(a, 'Military')
  await click(a, 'Open military production')
  await order(a, 'Train Infantry')
  for (let i = 0; i < 4; i++) await order(a, 'Queue unit')
  await click(a, 'Research')
  await order(a, 'Start research')
  await advance(45 * MIN)
  assert.equal(app.store.current.armies[0].units.Infantry, 5)
  await click(a, 'Map')
  if (await a.locator('aside').isVisible()) await click(a, 'Close panel')
  await click(a, 'Fit continent')
  await shot(a, 'world')
  await click(a, 'Find capital')
  await shot(a, 'home')
  await click(a, 'Diplomacy')
  await a.locator('summary').filter({ hasText: 'One-time trade' }).click()
  await order(a, 'Send trade')
  await click(b, 'Diplomacy')
  await b.getByText('Trade offer', { exact: true }).waitFor()
  await shot(b, 'trade')
  await order(b, 'Accept')
  await a.getByText('Trade offer', { exact: true }).waitFor({ state: 'hidden' })
  await a.locator('summary').filter({ hasText: 'Declare war' }).click()
  a.on('dialog', (dialog) => dialog.accept())
  const war = await order(a, 'Declare war')
  assert.equal(war.wars[0].status, 'MOBILIZING')
  await b
    .getByText(/Mobilization ·/)
    .first()
    .waitFor()
  await shot(b, 'mobilizing')
  await advance(HOUR)
  await click(a, 'Military')
  await a.locator('summary').filter({ hasText: 'Move or attack' }).click()
  const march = await order(a, 'Attack')
  await advance(march.armies[0].move!.arrivesAt - now)
  await a.getByText('Live battles', { exact: true }).waitFor()
  await shot(a, 'battle')
  await advance(10 * MIN)
  assert.equal(app.store.current.land[zones[1][0]].occupier, 1)
  await click(a, 'Diplomacy')
  await a.locator('summary').filter({ hasText: 'Propose peace' }).click()
  await shot(a, 'occupied')
  await order(a, 'Status quo')
  await b.getByText('Peace offer', { exact: true }).waitFor()
  await order(b, 'Accept')
  assert.equal(app.store.current.wars[0].status, 'ENDED')
  assert.deepEqual(errors, [])
  console.log(
    'PASS • 24 accounts, two live browsers, recruitment, research, trade, declaration, mobilization, attack, occupation and accepted peace'
  )
} finally {
  await browser.close()
  await app.io.close()
  if (/^campaign_[0-9a-f]{32}$/.test(schema))
    await db.$executeRawUnsafe('DROP SCHEMA "' + schema + '" CASCADE')
  await db.$disconnect()
}
