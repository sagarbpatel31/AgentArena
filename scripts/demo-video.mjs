// Capture the actual offline build. Captions are added after each interaction.
// The audience scene is explicitly a practice room. CI never touches a live room.
import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import { mkdir, writeFile, readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const dir = 'test-results/video'
await mkdir(dir, { recursive: true })
const browser = await chromium.launch()
const url = pathToFileURL('dist/AgentArena.html').href
let n = 0
const shots = []
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    reducedMotion: 'reduce',
  })
  const click = (name) =>
    page.getByRole('button', { name, exact: true }).click()
  async function frame(target, caption) {
    const id = ++n
    await page
      .locator(target)
      .first()
      .evaluate(
        (el, { id, caption }) => {
          document.getElementById('caption')?.remove()
          document.body.style.paddingBottom = '360px'
          const rect = el.getBoundingClientRect()
          window.scrollTo(
            0,
            window.scrollY + rect.top - Math.max(28, (772 - rect.height) / 2),
          )
          const footer = document.createElement('div')
          footer.id = 'caption'
          footer.style.cssText =
            'position:fixed;inset:auto 0 0;z-index:999999;background:#09151f;color:#f0f9ff;padding:20px 50px 28px;font:600 28px/1.4 system-ui;border-top:2px solid #263947;pointer-events:none'
          const tag = document.createElement('div')
          tag.style.cssText =
            'color:#58eac3;letter-spacing:3px;font:700 16px monospace;margin-bottom:10px'
          tag.textContent =
            'AGENTARENA    /    ' + String(id).padStart(2, '0') + '    OF    10'
          const bar = document.createElement('div')
          bar.style.cssText =
            'position:absolute;bottom:0;left:0;height:7px;background:#58eac3;width:' +
            id * 10 +
            '%'
          footer.append(tag, caption, bar)
          document.body.append(footer)
        },
        { id, caption },
      )
    await page.mouse.move(1, 1)
    await page.screenshot({
      path: dir + '/' + id + '.png',
      animations: 'disabled',
    })
    shots.push("file '" + id + ".png'\nduration 7")
  }
  await page.goto(url)
  await frame(
    '.homeGrid',
    'A refund succeeds. The receipt disappears. Should the agent pay again?',
  )
  await page.getByRole('link', { name: 'Break my agent', exact: true }).click()
  await frame(
    '.breaker main',
    'This policy passes all 12 tests. Now give the same request to two workers.',
  )
  await click('Run 8 race tests')
  await frame(
    '.brPanel',
    'Three new failures. Across eight races, the agent pays 135 extra credits.',
  )
  await frame(
    '.brCases',
    'Both workers see an empty ledger. One 80-credit approval becomes two payments.',
  )
  await frame(
    '#repair',
    'Local Llama proposes one change. Check and write in a single transaction.',
  )
  await click('Apply & retest 20 cases')
  await frame(
    '.brSplit',
    'Replay the same request. The second worker now reuses the first receipt.',
  )
  await frame(
    '#repair',
    'All 20 tests pass. Export the evidence or run the repaired adapter in the SDK.',
  )
  const [item] = await Promise.all([
    page.waitForEvent('download'),
    click('Visual report'),
  ])
  const html = await readFile(await item.path(), 'utf8')
  await page.getByRole('link', { name: 'Inventory', exact: true }).click()
  await click('Run 8 race tests')
  await click('Pick location changed failed')
  await frame(
    '.brCases',
    'The same mistake can oversell a warehouse. West reserves six units with four in stock.',
  )
  await page.getByRole('link', { name: /Play audience battle/ }).click()
  await click('Receive a shipment')
  await frame(
    '.brPanel',
    'Practice here, then host on Convex. Judges pick races and both policies face the same test.',
  )
  await page.setContent(html)
  await frame(
    'header',
    'Take the report to staging. Verify the same one-write guarantee with real workers.',
  )
} finally {
  await browser.close()
}
assert.equal(n, 10)
await writeFile(dir + '/shots.txt', shots.join('\n') + "\nfile '10.png'\n")
const name = 'AgentArena-demo.mp4'
execFileSync(
  'ffmpeg',
  [
    '-loglevel',
    'error',
    '-y',
    '-f',
    'concat',
    '-safe',
    '0',
    '-i',
    'shots.txt',
    '-vf',
    'fps=24,format=yuv420p',
    '-t',
    '70',
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '17',
    '-movflags',
    '+faststart',
    name,
  ],
  { cwd: dir },
)
const duration = Number(
  execFileSync(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', name],
    { cwd: dir },
  ),
)
assert.ok(duration >= 69 && duration <= 71)
console.log('Verified', duration, 'second captioned walkthrough')
