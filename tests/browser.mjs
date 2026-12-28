import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
const browser = await chromium.launch()
try {
  for (const width of [1440, 1024, 390, 320]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(pathToFileURL('dist/AgentArena.html').href)
    const click = (name) =>
      page.getByRole('button', { name, exact: true }).click()
    await page.getByRole('heading', { name: 'Airline booking' }).waitFor()
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      width,
    )
    await page.locator('select[aria-label="Playback speed"]').selectOption('4')
    await click('Run simulation')
    await page
      .getByText('1 of 3 travelers have a unique seat', { exact: true })
      .waitFor({ timeout: 6500 })
    await click('Run recovery')
    await page
      .getByText('All travelers seated', { exact: true })
      .waitFor({ timeout: 6500 })
    await click('Run history')
    assert.equal(await page.getByRole('button', { name: 'Inspect' }).count(), 2)
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
}
