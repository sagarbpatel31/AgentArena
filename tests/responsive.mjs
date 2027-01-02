import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'

const url = pathToFileURL('dist/AgentArena.html').href
const browser = await chromium.launch()
const sizes = [
  [320, 568],
  [390, 844],
  [667, 375],
  [670, 920],
  [768, 1024],
  [850, 1180],
  [851, 820],
  [1024, 768],
  [1050, 800],
  [1210, 800],
  [1280, 720],
  [1366, 768],
  [1440, 900],
  [1920, 1080],
  [2560, 1440],
  [3440, 1440],
  [3840, 2160],
]
try {
  const page = await browser.newPage({ reducedMotion: 'reduce' })
  page.setDefaultTimeout(6000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  async function check(route) {
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height })
      const label = route + ' at ' + width + '×' + height
      const metrics = await page.evaluate(() => {
        const main = document.querySelector('main.wrap')
        const rect = (sel) =>
          document.querySelector(sel)?.getBoundingClientRect()
        const box = main.getBoundingClientRect()
        const nav = rect('nav .wrap')
        const outside = [
          ...document.querySelectorAll(
            '.brCases,.brActions,.homeButtons,.homeCases,.homeModels,.wbRules,.wbSetup,.cmpControls,.brChoices,.ba-setup',
          ),
        ]
          .filter((e) => e.clientWidth && e.scrollWidth > e.clientWidth + 1)
          .map((e) => e.className)
        const together = (a, b) => {
          const left = rect(a),
            right = rect(b)
          return !!left && !!right && left.right <= right.left
        }
        return {
          overflow:
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
          used: box.width / document.documentElement.clientWidth,
          aligned: !nav || Math.abs(nav.left - box.left) < 1,
          outside,
          split: together('.homePitch', '.homeReceipt'),
          third: together('.homeReceipt', '.homeExplore'),
          results: together('.wbSetup', '.wbOutput'),
          panels: together('.brLab .brPanel', '.brLab .brCases'),
          bottom: rect('.homeReceipt .homeButtons')?.bottom,
        }
      })
      assert.equal(metrics.overflow, 0, label)
      assert.ok(
        metrics.used >= 0.88 && metrics.aligned,
        label + ' should use available width and align with navigation',
      )
      assert.deepEqual(metrics.outside, [], label)
      if (route === 'home') {
        assert.equal(metrics.split, width > 850, label)
        assert.equal(metrics.third, width >= 1780 && width / height >= 2, label)
        if (width >= 1024 && height >= 720)
          assert.ok(
            metrics.bottom <= height,
            label + ' should show walkthrough controls',
          )
      }
      if (route === 'test' || route === 'inventory')
        assert.equal(metrics.results, width >= 1210, label)
      if (route === 'break') assert.equal(metrics.panels, width >= 1050, label)
    }
    console.log(route, 'fits', sizes.length, 'screen sizes')
  }
  for (const route of [
    'home',
    'break',
    'test',
    'inventory',
    'compare',
    'battle',
    'arena=H2-233',
    'race',
    'proof',
    'reliability',
    'stress',
    'demo',
    'play',
    'live',
    'simulator',
  ]) {
    // A new document avoids checking the previous screen before hashchange.
    await page.goto(url + '?layout=' + route + '#' + route)
    await page.locator('main.wrap').waitFor()
    if (route === 'break') {
      await page.getByRole('button', { name: 'Run 8 race tests' }).click()
      await page
        .getByRole('button', { name: 'Apply & retest 20 cases' })
        .click()
    }
    await check(route)
    if (route === 'break') await page.getByText(/20\/20 passed/).waitFor()
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
