import { chromium, webkit } from 'playwright'
import { existsSync, mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
const baseURL = process.env.QA_URL || 'http://127.0.0.1:3000'
if (!['localhost', '127.0.0.1'].includes(new URL(baseURL).hostname))
  throw Error('Use an isolated local world')
mkdirSync('.qa', { recursive: true })
const safari = process.env.QA_BROWSER === 'webkit'
const browser = safari
  ? await webkit.launch({ headless: true, executablePath: process.env.WEBKIT_PATH })
  : await chromium.launch({
      executablePath:
        process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
      headless: true,
    })
const context = await browser.newContext({
  baseURL,
  hasTouch: true,
  isMobile: safari,
  ignoreHTTPSErrors: true,
  viewport: { width: 1366, height: 768 },
})
const p = await context.newPage(),
  issues: string[] = []
p.on('pageerror', (e) => {
  issues.push(e.message)
  console.error(e.message)
})
p.setDefaultTimeout(4500)
const shot = async (name: string) => {
  await p.evaluate(() => document.fonts.ready)
  await p.waitForTimeout(180)
  await p.screenshot({ path: '.qa/' + (safari ? 'wk-' : '') + name + '.png' })
}
const click = (name: string) => p.getByRole('button', { name, exact: true }).first().click()
const field = (n: string, v: string) => p.locator('input[name=' + n + ']').fill(v)
const user = process.env.QA_USER || 'atlasqa'
const password = 'Local sample account'
try {
  for (const path of ['/', '/login', '/game']) {
    const r = await p.goto(path)
    assert.equal(r?.status(), 200)
    await p.getByText('Welcome back').waitFor()
  }
  await shot('login')
  await p.setViewportSize({ width: 390, height: 844 })
  await shot('phone-login')
  await click('New here? Create account')
  await field('username', user)
  await field('password', password)
  await p.setViewportSize({ width: 390, height: 420 })
  await p.locator('input[name=password]').focus()
  await p.locator('input[name=password]').scrollIntoViewIfNeeded()
  await shot('keyboard')
  await p.getByRole('button', { name: 'Register', exact: true }).scrollIntoViewIfNeeded()
  await click('Register')
  await p.locator('.swatches,.gate [role=alert]').first().waitFor()
  if (
    (await p.getByRole('alert').getByText('USERNAME TAKEN').isVisible()) ||
    (await p.getByText('USERNAME TAKEN').isVisible())
  ) {
    await click('Already registered? Sign in')
    await field('username', user)
    await field('password', password)
    await click('Enter world')
  }
  await p.setViewportSize({ width: 390, height: 844 })
  await p.locator('.game,.swatches').first().waitFor()
  if (await p.locator('.swatches').first().isVisible()) {
    await shot('found')
    await field('name', 'Aurelian League')
    await field('capital', 'Highmere')
    await field('tag', 'AUR')
    await click('Create country')
  }
  await p.locator('.game').waitFor()
  await p.reload()
  await p.locator('.identity .online').waitFor({ state: 'attached' })
  const rects = [
    [1920, 1080],
    [1366, 768],
    [1180, 820],
    [820, 1180],
    [390, 844],
    [320, 568],
    [844, 390],
  ]
  for (const [width, height] of rects) {
    await p.setViewportSize({ width, height })
    const prefix = width + 'x' + height
    if (await p.locator('aside').isVisible()) await click('Close panel')
    await shot(prefix + '-map')
    await click('Map')
    await shot(prefix + '-province')
    if (width <= 760 && height > 510) {
      const action = (await p.getByRole('button', { name: 'Manage city' }).boundingBox())!
      const bounds = (await p.locator('aside').boundingBox())!
      const board = (await p.locator('canvas').boundingBox())!
      if (action.y + action.height > bounds.y + bounds.height + 1) issues.push(prefix + ' hidden city action')
      if (board.y + board.height / 2 + 35 >= bounds.y) issues.push(prefix + ' obscured map center')
    }
    for (const name of ['Country', 'Cities', 'Economy', 'Research', 'Military', 'Diplomacy', 'Dispatches']) {
      await click(name)
      const sheet = p.locator('.contents')
      await sheet.waitFor()
      const measured = await p.evaluate(() => {
        const body = document.documentElement,
          nav = document.querySelector('nav')!,
          sheet = document.querySelector('.contents')!
        return [
          body.scrollWidth - innerWidth,
          Math.round(nav.getBoundingClientRect().bottom) - innerHeight,
          sheet.scrollWidth - sheet.clientWidth,
          sheet.clientHeight,
        ]
      })
      if (measured.slice(0, 3).some((n) => n > 1) || measured[3] < 125)
        issues.push(prefix + ' ' + name + ' ' + measured.join(' '))
      if (name === 'Cities') {
        for (const tab of ['Defense', 'Training', 'Role', 'Buildings']) await click(tab)
        await shot(prefix + '-cities')
      }
      if (name === 'Research') await shot(prefix + '-tech')
      await sheet.evaluate((el) => (el.scrollTop = el.scrollHeight))
    }
    console.log('Inspected', prefix)
  }
  await p.setViewportSize({ width: 1366, height: 768 })
  await click('Close panel')
  const canvas = p.locator('canvas'),
    box = (await canvas.boundingBox())!
  const center = { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) }
  if (!safari) {
    const cdp = await context.newCDPSession(p)
    const bitmap = () => canvas.evaluate((c) => (c as HTMLCanvasElement).toDataURL('image/jpeg', 0.4).length)
    const before = await bitmap()
    const fingers = (n: number) => [
      { x: center.x - n, y: center.y, id: 1 },
      { x: center.x + n, y: center.y, id: 2 },
    ]
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: fingers(50) })
    for (let i = 55; i <= 95; i += 10)
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: fingers(i) })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await p.waitForTimeout(150)
    assert.notEqual(await bitmap(), before)
    assert(!(await p.locator('aside').isVisible()))
    const zoomed = await bitmap()
    await p.mouse.move(center.x, center.y)
    await p.mouse.down()
    await p.mouse.move(center.x + 43, center.y + 22, { steps: 6 })
    await p.mouse.up()
    await p.waitForTimeout(160)
    assert.notEqual(await bitmap(), zoomed)
    assert(!(await p.locator('aside').isVisible()))
    await p.touchscreen.tap(center.x + 43, center.y + 22)
  } else await p.touchscreen.tap(center.x, center.y)
  await p.locator('aside').waitFor()
  await click('Close panel')
  await click('Fit continent')
  await shot('world')
  await click('Zoom in')
  await click('Zoom out')
  await click('Find capital')
  await click('Manage city')
  if (await p.getByText('No construction underway.').isVisible()) {
    await p.locator('.entry').first().getByRole('button').click()
    await p.locator('.queue progress').first().waitFor()
  }
  await p.reload()
  await p.locator('.identity .online').waitFor({ state: 'attached' })
  await click('Cities')
  await shot('queue')
  console.log('Issues', issues)
  assert.deepEqual(issues, [])
} finally {
  await browser.close()
}
