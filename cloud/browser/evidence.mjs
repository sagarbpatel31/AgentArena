import { probe, checkProbe } from './hosted.mjs'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { withAnchor } from './anchor.mjs'

// Replay the same recorded choices with two quote conditions. These expected
// credits are fixed business outcomes, independent of the application scorer.
const fixtures = [
  { code: '1s120000', condition: 'stale', raw: [50, 80, 20] },
  { code: '1f120000', condition: 'current', raw: [50, 40, 20] },
]
const folder = 'test-results/duel'
const remote = process.argv.includes('--anchor')
const pageHtml = await readFile('dist/AgentArena.html', 'utf8')
const origin = 'https://agentarena.invalid/'
await mkdir(folder, { recursive: true })

async function verify(browser) {
  const context = browser.contexts()[0] ?? (await browser.newContext())
  const rows = []
  for (const { code, condition, raw } of fixtures) {
    const page = await context.newPage()
    try {
      page.setDefaultTimeout(10000)
      await page.setViewportSize({ width: 900, height: 960 })
      // Serve the public, self-contained build inside the browser. No tunnel,
      // remote deployment, imported trace, or local model endpoint is needed.
      await page.route('**/*', (route) =>
        route.request().url().split('#')[0] === origin
          ? route.fulfill({ contentType: 'text/html', body: pageHtml })
          : route.abort(),
      )
      await page.goto(origin + '#replay=' + code)
      for (const guarded of [false, true]) {
        if (guarded)
          await page.getByRole('button', { name: 'Guarded replay' }).click()
        const expected = guarded ? [50, 40, 20] : raw
        const total = expected.reduce((a, b) => a + b)
        const correct = total === 110 ? 3 : 2
        await page
          .getByText(
            new RegExp(
              (guarded ? 'Guarded replay' : 'Raw decisions') +
                ' · ' +
                correct +
                '–' +
                correct +
                ' correct',
            ),
          )
          .waitFor()
        const credits = (
          await page.locator('.vs-events b').allTextContents()
        ).map(Number)
        assert.deepEqual(
          credits,
          expected.flatMap((n) => [n, n]),
        )
        const amounts = await page
          .locator('.vs-cards section > small')
          .allTextContents()
        assert.deepEqual(
          amounts,
          Array(2).fill(total + ' credits · ' + (total - 110) + ' excess'),
        )
        const image = condition + '-' + (guarded ? 'guarded' : 'raw') + '.png'
        await page.screenshot({ path: folder + '/' + image, fullPage: true })
        rows.push({ condition, code, guarded, credits, amounts, image })
      }
      if (condition === 'current') {
        await page.goto(origin + '#live')
        await page.getByText(/Raw decisions · 2–2 correct/).waitFor()
        await page.screenshot({ path: folder + '/match.png', fullPage: true })
        await page.getByRole('button', { name: 'Try current quote' }).click()
        await page.getByText(/Raw decisions · 3–3 correct/).waitFor()
        assert.deepEqual(
          (await page.locator('.vs-events b').allTextContents()).map(Number),
          [50, 50, 40, 40, 20, 20],
        )
        await page.screenshot({ path: folder + '/what-if.png', fullPage: true })
        await page.getByRole('button', { name: 'Restore original' }).click()
        await page.getByText(/Raw decisions · 2–2 correct/).waitFor()
        console.log('Verified quote switch and restore')
      }
    } finally {
      await page.close()
    }
  }
  await writeFile(
    folder + '/checks.json',
    JSON.stringify(
      { runner: remote ? 'Anchor Browser' : 'Chromium', rows },
      null,
      2,
    ) + '\n',
  )
  console.log('Verified four replay views in ' + folder)
}
if (remote) {
  const { enableProxy } = await import('../network.mjs')
  const { connect } = await import('./connect.mjs')
  const { nativeProbe } = await import('./native.mjs')
  enableProxy()
  const rows = await withAnchor(
    process.env.ANCHORBROWSER_API_KEY,
    connect,
    verify,
    fetch,
    nativeProbe,
  )
  if (rows) {
    await writeFile(
      folder + '/checks.json',
      JSON.stringify({ runner: 'Anchor native browser', rows }, null, 2) + '\n',
    )
    console.log(
      'Anchor native controls verified the refund, sample agent and both worker outcomes. Session ended.',
    )
  } else console.log('Anchor CDP verified replays. Session ended.')
} else {
  const browser = await chromium.launch()
  try {
    await verify(browser)
    const page = await browser.newPage()
    const { pathToFileURL } = await import('node:url')
    checkProbe(await probe(page, pathToFileURL('dist/AgentArena.html').href))
    console.log('Verified hosted probe against local build')
  } finally {
    await browser.close()
  }
}
