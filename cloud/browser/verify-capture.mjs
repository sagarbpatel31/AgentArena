// Re-check actual captured screenshots in CI. Never starts a browser session.
import { nativeProbe, screens } from './native.mjs'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const read = (name) =>
  readFile(new URL('../../examples/anchor/' + name, import.meta.url))
const record = JSON.parse(await read('checks.json'))
let index = 0
async function fixture(url) {
  if (!url.endsWith('/screenshot')) return Response.json({})
  if (index >= screens.length) throw Error('Unexpected extra capture')
  return new Response(await read('anchor-' + screens[index++].name + '.png'))
}
const rows = await nativeProbe(
  fixture,
  {},
  'fixture',
  async () => {},
  async () => {},
)
assert.deepEqual(record.rows, rows)
console.log('Verified archived Anchor evidence offline')
