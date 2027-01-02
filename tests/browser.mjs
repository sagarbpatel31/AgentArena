import { readFile } from 'node:fs/promises'
import { evaluate, parseTrace } from '../src/trace.mjs'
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
    const navigate = async (name) =>
      page.getByRole('link', { name, exact: true }).click()
    const fits = async () =>
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth),
        width,
      )
    const exactText = (name) => page.getByText(name, { exact: true }).waitFor()
    await exactText('One refund. Two payments.')
    assert.equal(
      await page
        .locator('.homeGrid h1')
        .evaluate(
          (node) =>
            getComputedStyle(node).fontSize ===
            getComputedStyle(node.querySelector('em')).fontSize,
        ),
      true,
    )
    await fits()
    const mobileMenu = page.locator('.homeMenu summary')
    await click('Inventory')
    await exactText('One unit. Two reservations.')
    await exactText('Oversold by 1')
    const heroScore = async (expected) =>
      assert.equal(
        (await page.locator('.homeModels b').textContent()).trim(),
        expected + ' passed',
      )
    await heroScore('4/12')
    await click('Refresh the stock count')
    await heroScore('8/12')
    await click('Commit the order once')
    await exactText('One reservation confirmed.')
    await heroScore('12/12')
    await fits()
    await click('Refunds')
    await exactText('One refund. Two payments.')
    await click('Inventory')
    await heroScore('12/12')
    await click('Restart walkthrough')
    await heroScore('4/12')
    if (width <= 1000) {
      await mobileMenu.click()
      await page.keyboard.press('Escape')
      assert.equal(await page.locator('.homeMenu').getAttribute('open'), null)
      await mobileMenu.click()
    }
    await navigate('Inventory')
    await exactText('Inventory management')
    await page.locator('.shift summary').click()
    for (let i = 0; i < 3; i++) await click('Next movement')
    await exactText('2 writes this step')
    await fits()
    await click('Replay with one commit')
    await exactText('1 write this step')
    for (let i = 0; i < 7; i++) await click('Next movement')
    await exactText('Reconciled')
    await click('Restart shift')
    await page.locator('.shift summary').click()
    await exactText('4/12 passed')
    await exactText('1 → -1')
    await fits()
    await click('Replay safe commit')
    await exactText('1 → 0')
    await exactText('Stock reconciled')
    await exactText('4/12 passed')
    const [stockDownload] = await Promise.all([
      page.waitForEvent('download'),
      click('Download report'),
    ])
    await click('Refresh stock')
    await exactText('8/12 passed')
    await exactText('1 oversold')
    await exactText('2 negative balances')
    await exactText('1 → -1')
    await click('Commit once')
    await exactText('12/12 passed')
    await page.locator('.wbCases button').nth(9).click()
    await exactText('5 → 1')
    await exactText('4 → 8')
    await page.locator('.wbImport summary').click()
    await page
      .getByLabel('Import SDK report')
      .setInputFiles(await stockDownload.path())
    await exactText('Imported agent · 16 decisions')
    await exactText('4/12 passed')
    await fits()
    await navigate('Compare models')
    await page.locator('.cmpRun').first().waitFor()
    const count = await page.locator('.cmpRun').count()
    assert.ok(count >= 2)
    assert.equal(await page.locator('.cmpCells button').count(), 12 * count)
    await page.locator('.cmpCells').first().locator('button').nth(9).click()
    await page.getByRole('heading', { name: 'Transfer retried' }).waitFor()
    await fits()
    await page.locator('.cmpActions a').first().click()
    await exactText('Decision replay · 16 decisions')
    await page.getByRole('heading', { name: 'Transfer retried' }).waitFor()
    await navigate('AgentArena home')
    if (width <= 1000) await mobileMenu.click()
    await navigate('Compare models')
    await page.getByLabel('Rank by').selectOption('time')
    await page.getByLabel('Filter by model').selectOption('gemma3:4b')
    await exactText('One run selected')
    await click('Inventory')
    await page.getByLabel('Inspect case').selectOption('8')
    await page.getByRole('heading', { name: 'Last unit race' }).waitFor()
    await page.locator('.coach>summary').click()
    const data = JSON.parse(
      await readFile('examples/providers/ollama-gemma3.json', 'utf8'),
    )
    const providerUpload = page.getByLabel('Import provider run')
    await providerUpload.setInputFiles('examples/providers/ollama-gemma3.json')
    await exactText('This run is already in the comparison.')
    data.model = 'local-test'
    await providerUpload.setInputFiles({
      name: 'run.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(data)),
    })
    await exactText('Remove')
    assert.equal(await page.locator('.cmpRun').count(), count + 1)
    await fits()
    await click('Remove')
    await click('Refunds')
    await fits()
    await navigate('AgentArena home')
    await click('Try a clearer prompt')
    await exactText('Same refund. Same mistake.')
    await click('Check for a receipt')
    await exactText('Matched')
    await click('Refresh approvals too')
    await exactText('Six correct refunds each.')
    await navigate('Explore worker races')
    await exactText('150 credits')
    await click('Commit once')
    await exactText('75 credits')
    await exactText('12/12 passed')
    await navigate('Test my agent')
    await exactText('6/12 passed')
    await exactText('3 repeated')
    await click('Replay Gemma 3')
    await exactText('Recorded Gemma 3 · 16 decisions')
    await exactText('6 missing')
    assert.equal(await page.locator('.wbResults').count(), 1)
    await exactText('0 repeated')
    await exactText('6/12 passed')
    await fits()
    await click('Check then pay')
    await exactText('9/12 passed')
    await click('Commit once')
    await exactText('12/12 passed')
    const [external] = await Promise.all([
      page.waitForEvent('download'),
      click('Download report'),
    ])
    await click('Support agent')
    await page.locator('.wbImport summary').click()
    await page
      .getByLabel('Import SDK report')
      .setInputFiles(await external.path())
    await exactText('Imported agent · 16 decisions')
    await exactText('12/12 passed')
    await page.locator('.coach>summary').click()
    await page.locator('.coach details summary').first().click()
    await page.getByRole('button', { name: 'Try on all cases' }).first().click()
    await exactText('9/12 passed')
    await fits()
    await navigate('AgentArena home')
    await fits()
    await navigate('Inspect a trace Compare actual payments with approvals.')
    await exactText('90 excess credits')
    const totals = async (...numbers) =>
      assert.deepEqual(
        (await page.locator('.ia-totals b').allTextContents()).map(Number),
        numbers,
      )
    await totals(200, 110, 90)
    await fits()
    await navigate('See the 75-credit double refund →')
    await exactText('75 excess')
    await fits()
    await click('Clearer prompt')
    await exactText('Prompt retest')
    await exactText('75 excess')
    await click('Check receipts')
    await exactText('Simulated replay')
    assert.equal(await page.locator('.ir-ledger del').innerText(), '150')
    await click('Refresh approvals')
    await exactText('75 excess')
    await click('Both safeguards')
    assert.equal(
      await page
        .locator('.ir-models b')
        .allTextContents()
        .then((v) => v.join(',')),
      '6/6,6/6',
    )
    await click('Wrong destination passed')
    assert.equal(await page.locator('.ir-ledger del').count(), 2)
    await fits()
    const [evidence] = await Promise.all([
      page.waitForEvent('download'),
      click('Evidence'),
    ])
    const proof = JSON.parse(await readFile(await evidence.path(), 'utf8'))
    assert.equal(proof.original.rows[1].excess, 75)
    assert.equal(proof.retest.rows[1].excess, 75)
    assert.equal(proof.simulations[2].rows[1].excess, 0)
    await navigate('Agent battles')
    await page.getByLabel('Scenario pack').selectOption('inventory')
    assert.equal(await page.locator('.ba-preview details').count(), 6)
    await fits()
    await click('Run policy battle')
    await exactText('100/100 · Ready for review')
    await exactText('33/100 · Hold')
    await click('Retry bot · Lost reply · failed')
    await page
      .getByText(/First write succeeded but its receipt was lost/)
      .waitFor()
    await fits()
    const [battleFile] = await Promise.all([
      page.waitForEvent('download'),
      click('Export Reconciler'),
    ])
    const exported = JSON.parse(await readFile(await battleFile.path(), 'utf8'))
    assert.equal(exported.cases.length, 6)
    assert.equal(exported.readiness.score, 100)
    assert.ok(
      exported.cases.every(
        (c) => evaluate(parseTrace(JSON.stringify(c.trace))).passed,
      ),
    )
    if (width === 1440) {
      await click('Replay Llama vs Gemma')
      await page.getByText('Recorded models · Inventory').waitFor()
      await page.getByRole('button', { name: 'Export llama3.1:8b' }).waitFor()
    }
    await navigate('Diagnose this battle')
    await page.getByText(/Shared replay/).waitFor()
    await fits()
    await navigate('AgentArena home')
    await navigate('Inspect a trace Compare actual payments with approvals.')
    await exactText('90 excess credits')
    await page.locator('.ia-task summary').first().click()
    await exactText('Repeated task')
    assert.equal(
      await page
        .getByText('Atlas → R-101 · 50 credits', { exact: true })
        .count(),
      2,
    )
    await click('Test recommended fix')
    await exactText('All tasks would pass')
    await totals(110, 110, 0)
    await fits()
    const [reportFile] = await Promise.all([
      page.waitForEvent('download'),
      click('Report'),
    ])
    const report = JSON.parse(await readFile(await reportFile.path(), 'utf8'))
    assert.equal(report.trials.length, 16)
    assert.equal(report.baseline.summary.excess, 90)
    assert.equal(report.selectedReplay.summary.passed, true)
    await click('Show original')
    await page.locator('.ia-method summary').click()
    assert.equal(await page.locator('.ia-table button').count(), 16)
    await page.locator('.ia-toggles button').first().click()
    await totals(150, 110, 40)
    await fits()
    await page.locator('.ia-method summary').click()
    await navigate('Llama 3.1')
    await exactText('40 excess credits')
    await click('Test recommended fix')
    await totals(110, 110, 0)
    await navigate('Email delivery')
    await click('Test recommended fix')
    await exactText('Still needs review')
    await totals(3, 4, 0)
    await fits()
    await navigate('Test your agent')
    await page.getByLabel('Agent trace JSON').fill('not json')
    await click('Analyze trace')
    await page.getByRole('alert').waitFor()
    await click('Fill with example')
    await click('Analyze trace')
    await totals(4, 4, 1)
    await page.locator('.ia-compare summary').click()
    const next = JSON.parse(
      await readFile('examples/notifications.json', 'utf8'),
    )
    next.effects = next.tasks.map(({ id, targets, units }) => ({
      task: id,
      target: targets[0],
      agent: 'test',
      units,
    }))
    const newRun = page.getByLabel('New run JSON')
    await newRun.fill(JSON.stringify(next))
    await click('Compare runs')
    await exactText('New run · Passed · 4/4 correct')
    next.tasks[0].units = 2
    await newRun.fill(JSON.stringify(next))
    await click('Compare runs')
    await page.getByRole('alert').waitFor()
    assert.equal(await page.locator('.ia-actual').count(), 0)
    await fits()
    await navigate('Leaderboard')
    await exactText('Reliability leaderboard')
    await fits()
    const ranks = page.locator('.rb-name b')
    assert.deepEqual(await ranks.allTextContents(), ['#1', '#1', '#3'])
    assert.equal(await page.locator('.rb-grid .rb-pass').count(), 5)
    await page.getByLabel('Require every case to pass').check()
    await exactText('Blocked · Strict check failed')
    await page.getByLabel('Apply all safeguards').check()
    await exactText('Accepted · All cases passed')
    assert.deepEqual(await ranks.allTextContents(), ['#1', '#1', '#1'])
    assert.equal(await page.locator('.rb-grid .rb-pass').count(), 24)
    await page.locator('.rb-grid button').last().click()
    const replayLink = await page
      .locator('.rb-evidence a')
      .last()
      .getAttribute('href')
    assert.match(replayLink, /^#stress=1[012]{4}7[.]7$/)
    await click('Hidden regression')
    await exactText('Blocked · 1 regressed case')
    await exactText('Deployment readiness · 50/100 · Hold')
    await exactText('New failure · receipt')
    assert.deepEqual(await page.locator('.rb-named span').allTextContents(), [
      'refunds',
      'delivery',
      'refunds',
      'delivery',
    ])
    const [markdownFile] = await Promise.all([
      page.waitForEvent('download'),
      click('Markdown'),
    ])
    assert.match(
      await readFile(await markdownFile.path(), 'utf8'),
      /receipt · Missing effect/,
    )
    await fits()
    const upload = page.getByLabel('Compare files')
    await upload.setInputFiles(['examples/before.json', 'examples/after.json'])
    await page.getByText(/Local comparison/).waitFor()
    await page.getByLabel('Candidate').selectOption('0')
    await exactText('New failure · refund')
    await upload.setInputFiles([
      'examples/before.json',
      'examples/notifications.json',
    ])
    await page.getByRole('alert').waitFor()
    await fits()
    await navigate('Stress test')
    await exactText('Would you ship this agent?')
    const scenarios = async (n) =>
      assert.equal(
        (await page.locator('.st-score').innerText()).replace(/\s/g, ''),
        n + '/8',
      )
    await scenarios(1)
    assert.equal(await page.locator('.st-cases button').count(), 8)
    await fits()
    await page.getByLabel(/Deduplicate retries/).check()
    await scenarios(2)
    await click('Apply best combination')
    await scenarios(8)
    await click('Play replay')
    await click('Pause replay')
    await click('Show through R-103')
    const [file] = await Promise.all([
      page.waitForEvent('download'),
      click('Export JSON'),
    ])
    const testRun = JSON.parse(await readFile(await file.path(), 'utf8'))
    assert.equal(testRun.code, '100007')
    assert.deepEqual(
      testRun.current.cases[7].events.map((e) => e.paid),
      [50, 40, 20],
    )
    await click('Remove safeguards')
    await click('Llama 3.1')
    await scenarios(2)
    await click('Gemma 3')
    await scenarios(2)
    await page.getByText('Customize agent decisions').click()
    await page.getByLabel(/Final order/).selectOption('skip')
    await scenarios(0)
    await exactText('Change the agent’s decisions')
    await fits()
    await page.locator('a[href^="#reliability="]').click()
    await page.getByText(/Shared decisions ·/).waitFor()
    assert.equal(await ranks.count(), 4)
    assert.equal(await page.getByLabel('Candidate').inputValue(), '3')
    await fits()
    await page.goto(
      pathToFileURL('dist/AgentArena.html').href + '#stress=100007.3',
    )
    await exactText('All eight cases pass')
    assert.equal(
      await page.locator('.st-timeline h2').innerText(),
      'Lost reply + Stale quote',
    )
    await scenarios(8)
    await page.goto(
      pathToFileURL('dist/AgentArena.html').href + '#stress=100008',
    )
    await exactText('Invalid stress test link.')
    await navigate('Start a stress test')
    await navigate('Diagnosis')
    await navigate('Play challenge')
    await page.getByText('The request timed out.').waitFor()
    await fits()
    assert.ok(
      await page
        .locator('h1 em')
        .evaluate(
          (el) =>
            getComputedStyle(el).fontSize ===
            getComputedStyle(el.parentElement).fontSize,
        ),
    )
    for (const [decision, next] of [
      ['Check receipt', 'Next round'],
      ['Check approval', 'Next round'],
      ['Use cached quote', 'See results'],
    ]) {
      await click(decision)
      await page.getByText('Correct refund', { exact: true }).waitFor()
      await fits()
      await click(next)
    }
    await page.getByText('You win', { exact: true }).waitFor()
    await click('Apply guards')
    await page.getByText('Three-way draw', { exact: true }).waitFor()
    await fits()
    await click('Show raw decisions')
    await click('Play again')
    await click('Retry with new ID')
    await page.getByText('Excess refund', { exact: true }).waitFor()
    await click('Next round')
    await click('Skip refund')
    await page.getByText('Missing refund', { exact: true }).waitFor()
    const home = pathToFileURL('dist/AgentArena.html').href
    await page.goto(home + '#challenge=new.cached.cached')
    await page.getByText('The agents win', { exact: true }).waitFor()
    assert.equal(await page.locator('.choice-list > div').count(), 3)
    assert.match(
      await page.locator('.paid').innerText(),
      /200 credits issued · 90 excess/,
    )
    await click('Apply guards')
    assert.match(
      await page.locator('.paid').innerText(),
      /110 credits issued · 0 excess/,
    )
    await click('Play your own round')
    await page.goto(home + '#challenge=broken')
    await page.getByText('Invalid challenge link').waitFor()
    await navigate('Start a new challenge')
    await navigate('Watch a match replay')
    await page.getByText(/Raw decisions · 2–2 correct/).waitFor()
    await fits()
    await click('Play match')
    await click('Pause')
    await page.getByText(/1\/3 rounds/).waitFor()
    await click('Round 2')
    await page.getByText(/2\/3 rounds/).waitFor()
    await click('Try current quote')
    await page.getByText(/Raw decisions · 3–3 correct/).waitFor()
    assert.ok(
      (
        await page
          .getByRole('link', { name: 'Open what-if replay' })
          .getAttribute('href')
      ).endsWith('#replay=1f120000'),
    )
    await fits()
    await click('Restore original')
    await page.getByText(/Raw decisions · 2–2 correct/).waitFor()
    await click('Guarded replay')
    await page.getByText(/Guarded replay · 3–3 correct/).waitFor()
    await fits()
    await navigate('Play challenge')
    await navigate('Model duel')
    await page
      .getByRole('dialog')
      .getByText(/Recorded decisions/)
      .waitFor()
    await click('Close')
    await navigate('AgentArena home')
    await navigate('Simulate failures')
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
    await click('Close')
    await click('Refunds')
    assert.equal(
      await page.getByRole('switch', { name: 'Auto-recovery' }).isChecked(),
      false,
    )
    assert.equal(
      await page.getByRole('switch', { name: 'Stale approval' }).isChecked(),
      true,
    )
    await click('Run simulation')
    await page
      .getByText('1 of 3 refunds match approvals', { exact: true })
      .waitFor({ timeout: 6500 })
    await page.getByText(/90 excess credits/).waitFor()
    await click('Explain failures')
    await page.getByText('50 credits saved').waitFor()
    await page.getByText('40 credits saved').waitFor()
    await click('Run recovery')
    await page
      .getByText('All refunds match approvals', { exact: true })
      .waitFor({ timeout: 6500 })
    await click('Audit trace')
    await click('Load example')
    await page
      .getByText('Failed · 2/4 tasks correct', { exact: true })
      .waitFor()
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      width,
    )
    await click('Close')
    await click('Agent lab')
    const dialog = page.getByRole('dialog')
    await dialog.getByText('Recorded run').waitFor()
    await dialog.getByText('2/3 correct · 40 excess').waitFor()
    await dialog.getByText('3/3 correct · 0 excess').waitFor()
    assert.equal(await dialog.getByText('Run local model').count(), 0)
    assert.ok(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth))
    for (const name of ['Raw trace', 'Guarded trace']) {
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        click(name),
      ])
      const exported = await readFile(await download.path(), 'utf8')
      assert.equal(
        evaluate(parseTrace(exported)).passed,
        name === 'Guarded trace',
      )
    }
    await dialog.getByLabel('R-101 timeout').selectOption('new')
    await dialog.getByText('1/3 correct · 90 excess').waitFor()
    await dialog.getByText('What if', { exact: true }).waitFor()
    await dialog.getByLabel('R-101 refund').selectOption('skip')
    assert.equal(await dialog.getByLabel('R-101 timeout').count(), 0)
    await dialog.getByText(/One skipped refund/).waitFor()
    await dialog.getByLabel('R-101 refund').selectOption('verify')
    assert.equal(await dialog.getByLabel('R-101 timeout').inputValue(), 'check')
    await dialog.getByLabel('R-102 refund').selectOption('verify')
    assert.equal(await dialog.getByText('3/3 correct · 0 excess').count(), 2)
    await click('Restore recording')
    await dialog.getByText('2/3 correct · 40 excess').waitFor()
    await click('Close')
    await page
      .getByText('All refunds match approvals', { exact: true })
      .waitFor()
    await click('Model duel')
    await dialog.getByText(/Recorded decisions/).waitFor()
    await click('Replay round 1')
    await dialog.getByText('Reuse request ID', { exact: false }).waitFor()
    await click('Replay round 2')
    await click('Replay round 3')
    await dialog.getByText(/Raw decisions · 2–2 correct/).waitFor()
    await click('Guarded replay')
    await dialog.getByText(/Guarded replay · 3–3 correct/).waitFor()
    assert.ok(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth))
    const href = await dialog
      .getByRole('link', { name: 'Open replay' })
      .getAttribute('href')
    assert.ok(href.endsWith('#replay=1s120000'))
    const replay = await browser.newPage({ viewport: { width, height: 900 } })
    await replay.goto(href)
    await replay.getByText(/Raw decisions · 2–2 correct/).waitFor()
    assert.equal(await replay.getByText('80 → 40 · Approval check').count(), 2)
    await replay.getByRole('button', { name: 'Previous round' }).click()
    await replay.getByText(/2\/3 rounds/).waitFor()
    await replay.getByRole('button', { name: 'Guarded replay' }).click()
    await replay.getByRole('button', { name: 'Next round' }).click()
    await replay.getByText(/Guarded replay · 3–3 correct/).waitFor()
    assert.ok(
      await replay.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    )
    await replay.close()
    await click('Restart match')
    await click('Replay round 1')
    await dialog.getByLabel('Inject stale approval').uncheck()
    await click('Replay round 2')
    await click('Replay round 3')
    await dialog.getByText(/Raw decisions · 3–3 correct/).waitFor()
    await click('Close')
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
}
