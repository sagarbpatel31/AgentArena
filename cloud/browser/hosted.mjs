// Verify the replay and concurrency controls in the standalone build in CI.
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
