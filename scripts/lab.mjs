import { readFileSync } from 'node:fs'
process.env.MASTRA_TELEMETRY_DISABLED = 'true'
const { labServer } = await import('../cloud/lab/server.ts')
const html = readFileSync(
  new URL('../dist/AgentArena.html', import.meta.url),
  'utf8',
)
labServer(html).listen(5182, '127.0.0.1', () =>
  console.log('AgentArena with local inference at http://127.0.0.1:5182/'),
)
