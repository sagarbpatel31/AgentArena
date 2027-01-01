import { capture, ollama, schema, hosted } from './providers.mjs'
import { writeFileSync, existsSync } from 'node:fs'
import { validateCapture } from '../src/comparison.ts'
const [provider, model, out, confirm] = process.argv.slice(2)
if (
  !['ollama', 'llama.cpp', 'openai', 'anthropic'].includes(provider) ||
  !model ||
  !/^[a-zA-Z0-9][a-zA-Z0-9.:_/-]{0,74}$/.test(model) ||
  !out?.endsWith('.json') ||
  existsSync(out)
)
  throw Error('Pass provider, model and a new output.json path')
const paid = provider === 'openai' || provider === 'anthropic'
if (paid && confirm !== '--allow-paid')
  throw Error('Add --allow-paid to make 32 model calls with synthetic inputs')
let runner
if (paid) {
  const { enableProxy } = await import('../cloud/network.mjs')
  enableProxy()
  runner = hosted(
    provider,
    model,
    process.env[provider === 'openai' ? 'OPENAI_API_KEY' : 'ANTHROPIC_API_KEY'],
  )
} else if (provider === 'ollama') runner = ollama(model)
else runner = await (await import('./llama/local.mjs')).local(model, schema)
try {
  const report = await capture(provider, model, runner, (kind, n, actions) =>
    console.log(provider, model, kind ? 'inventory' : 'refunds', n, ...actions),
  )
  writeFileSync(out, JSON.stringify(validateCapture(report), null, 2) + '\n', {
    flag: 'wx',
  })
} finally {
  await runner.close?.()
}
