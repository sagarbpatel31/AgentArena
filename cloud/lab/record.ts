import { runAgent } from './agent.ts'
import { model, replay } from '../../src/lab.ts'

const choices = await runAgent(AbortSignal.timeout(120000), (choice) =>
  console.error('Tool action', choice),
)
const { trace } = replay(choices, false)
console.log(JSON.stringify({ ...trace, model, choices }, null, 2))
