import { readFileSync, statSync } from 'node:fs'
import { notify, summary } from './sentry.mjs'
import { enableProxy } from './network.mjs'
const [file, flag] = process.argv.slice(2)
if (!file || statSync(file).size > 1024 * 1024)
  throw Error('Provide an SDK report under 1 MiB')
const { plan } = JSON.parse(readFileSync(file, 'utf8'))
const event = summary(plan)
if (!event) console.log('No failed cases. Nothing sent.')
else if (flag !== '--send')
  console.log('Preview only', JSON.stringify(event, null, 2))
else {
  const dsn = process.env.SENTRY_DSN
  if (!dsn) throw Error('Set SENTRY_DSN in cloud/.env.sentry')
  if (dsn.startsWith('https:')) enableProxy()
  await notify(plan, dsn)
  console.log('Sentry accepted one aggregate test event.')
}
