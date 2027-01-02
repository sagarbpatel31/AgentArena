import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { readFile } from 'node:fs/promises'
const browser = await chromium.launch()
const url = pathToFileURL('dist/AgentArena.html').href
try {
  for (const width of [1440, 1024, 390, 320]) {
    const page = await browser.newPage({ viewport: { width, height: 850 } })
    page.setDefaultTimeout(6000)
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    const button = (name) => page.getByRole('button', { name, exact: true })
    const fits = async () =>
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth),
        width,
        page.url(),
      )
    await page.goto(url)
    await page
      .getByRole('link', { name: 'Break my agent', exact: true })
      .click()
    for (const stock of [false, true]) {
      if (stock)
        await page.getByRole('link', { name: 'Inventory', exact: true }).click()
      await button('Run 8 race tests').click()
      await page.getByText(stock ? '4/8' : '5/8', { exact: true }).waitFor()
      await fits()
      if (stock) await button('Pick location changed failed').click()
      await page
        .getByText(
          stock ? /West oversold by 2/ : /Recorded 160 credits in 2 writes/,
        )
        .waitFor()
      await button('Review repair').click()
      await button('Apply & retest 20 cases').click()
      await page.getByText(/20\/20 passed/).waitFor()
      await fits()
      assert.equal(await page.locator('.brSplit .brTrace').count(), 2)
      for (const name of ['Visual report', 'Evidence JSON', 'SDK adapter']) {
        const [item] = await Promise.all([
          page.waitForEvent('download'),
          button(name).click(),
        ])
        const file = await item.path()
        const body = await readFile(file, 'utf8')
        if (name === 'Visual report') {
          const report = await browser.newPage({
            viewport: { width, height: 850 },
          })
          await report.setContent(body)
          assert.equal(await report.locator('tbody tr').count(), 20)
          assert.equal(
            await report.evaluate(() => document.documentElement.scrollWidth),
            width,
          )
          assert.equal(await report.locator('script').count(), 0)
          await report.close()
        } else if (name === 'Evidence JSON')
          assert.equal(JSON.parse(body).after.passed, true)
        else assert.match(body, /export default function decide/)
      }
    }
    await page.getByRole('link', { name: /Play audience battle/ }).click()
    await button('Receive a shipment').click()
    await page.getByText(/0 vs 1/).waitFor()
    assert.equal(await button('Receive a shipment').isDisabled(), true)
    await fits()
    await page.goto(url + '#join=bad')
    await page.getByText(/Room closed/).waitFor()
    await page.goto(url + '#break=F2-333')
    await page.getByRole('alert').waitFor()
    assert.deepEqual(errors, [])
    console.log('Walkthrough, reports and audience controls passed at', width)
    await page.close()
  }
} finally {
  await browser.close()
}
