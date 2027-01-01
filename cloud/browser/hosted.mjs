// Also run against the standalone build in CI. Only this fixed function and
// the public URL are sent to Anchor. No environment, tokens or trace uploads.
export async function probe(page, root) {
  const result = []
  for (const code of ['1s120000', '1f120000']) {
    await page.goto(root + '#replay=' + code, {
      waitUntil: 'domcontentloaded',
      timeout: 22000,
    })
    for (const guarded of [false, true]) {
      if (guarded)
        await page
          .getByRole('button', { name: 'Guarded replay' })
          .click({ timeout: 8000 })
      await page
        .getByText(guarded ? /Guarded replay · / : /Raw decisions · /)
        .waitFor({ timeout: 8000 })
      result.push(
        (await page.locator('.vs-events b').allTextContents()).map(Number),
      )
    }
  }
  await page.goto(root + '#race', {
    waitUntil: 'domcontentloaded',
    timeout: 18000,
  })
  await page
    .getByText('150 credits', { exact: true })
    .waitFor({ timeout: 8000 })
  await page
    .getByRole('button', { name: 'Commit once', exact: true })
    .click({ timeout: 8000 })
  await page.getByText('75 credits', { exact: true }).waitFor({ timeout: 8000 })
  result.push(await page.locator('.raceOutcome strong').allTextContents())
  return result
}

export function checkProbe(result) {
  const correct = [50, 50, 40, 40, 20, 20]
  const expected = [
    [50, 50, 80, 80, 20, 20],
    correct,
    correct,
    correct,
    ['75 credits', '12/12 passed'],
  ]
  if (JSON.stringify(result) !== JSON.stringify(expected))
    throw Error('Hosted replay mismatch')
  return result
}

export async function hostedReplay(request, options, id) {
  const code =
    'return await (' +
    probe.toString() +
    ')(page,"https://polished-fly-694.convex.site/")'
  const res = await request(
    'https://api.anchorbrowser.io/v1/tools/execute-code?sessionId=' +
      encodeURIComponent(id),
    {
      ...options,
      method: 'POST',
      body: JSON.stringify({ code }),
      signal: AbortSignal.timeout(85000),
    },
  )
  if (!res.ok) throw Error('Anchor hosted checks failed, HTTP ' + res.status)
  let output
  try {
    const data = await res.json()
    if (data.success !== true) throw Error()
    output = JSON.parse(data.output)
  } catch {
    throw Error('Anchor hosted execution did not return replay evidence')
  }
  return checkProbe(output)
}
