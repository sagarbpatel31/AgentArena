import { setTimeout as delay } from 'node:timers/promises'
import { writeFile } from 'node:fs/promises'
import { createWorker } from 'tesseract.js'
import english from '@tesseract.js-data/eng'

// OS controls touch only this newly created Anchor session. Keep the signed
// connection URL, page text and credentials out of screenshots and diagnostics.
export const screens = [
  { name: 'refund', hash: 'proof', expected: ['One refund', '75 excess'] },
  { name: 'agent', hash: 'test', expected: ['Support agent', '6/12 passed'] },
  {
    name: 'race',
    hash: 'race',
    expected: ['Two workers', '150 credits', '9/12 passed'],
  },
  {
    name: 'guarded',
    selector: '.raceButtons button:nth-child(2)',
    expected: ['Two workers', '75 credits', '12/12 passed'],
  },
]
export function verifyText(text, expected) {
  // OCR occasionally joins words in short button labels. Allow variable
  // gaps between words but keep numeric tokens and their boundaries exact.
  return expected.every((item) => {
    const parts = item
      .split(' ')
      .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    return new RegExp('\\b' + parts.join('\\s*') + '\\b', 'i').test(text)
  })
}
export async function nativeProbe(
  request,
  options,
  id,
  save = writeFile,
  pause = delay,
  worker = createWorker,
) {
  const api = 'https://api.anchorbrowser.io/v1/sessions/' + id + '/'
  const root = 'https://polished-fly-694.convex.site/'
  const call = async (path, body) => {
    const res = await request(api + path, {
      ...options,
      method: body ? 'POST' : 'GET',
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(16000),
    })
    if (!res.ok) throw Error('Anchor ' + path + ' failed, HTTP ' + res.status)
    return res
  }
  const rows = []
  const reader = await worker('eng', 1, {
    langPath: english.langPath,
    gzip: true,
    cacheMethod: 'none',
  })
  try {
    for (const { name, hash, selector, expected } of screens) {
      if (hash) await call('goto', { url: root + '#' + hash })
      else await call('mouse/click', { selector, button: 'left' })
      let verified = false
      for (let attempt = 0; attempt < 2 && !verified; attempt++) {
        await pause(attempt ? 1800 : 1200)
        const image = await call('screenshot')
        const bytes = Buffer.from(await image.arrayBuffer())
        if (
          bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a' ||
          bytes.length < 3000 ||
          bytes.length > 8000000
        )
          throw Error('Anchor did not return a browser PNG')
        const file = 'anchor-' + name + '.png'
        await save('test-results/duel/' + file, bytes)
        const { data } = await reader.recognize(bytes)
        verified = verifyText(data.text, expected)
        if (verified) {
          console.log('Anchor verified', name, expected.join(', '))
          rows.push({ file, expected })
        }
      }
      if (!verified)
        throw Error(
          'Anchor image check failed for ' +
            name +
            '. Review the captured page.',
        )
    }
    return rows
  } finally {
    await reader.terminate()
  }
}
