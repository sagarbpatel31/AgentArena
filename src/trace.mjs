// Evaluate committed effects against a separately authored test fixture.
// Do not infer a successful write from an agent message or an attempted call.
export const limit = 1024 * 1024
const record = v => !!v && typeof v === 'object' && !Array.isArray(v)
const identifier = v => typeof v === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_./:-]{0,63}$/.test(v)
const quantity = v => Number.isSafeInteger(v) && v > 0 && v <= 1_000_000_000

export function parseTrace(source) {
  if (new TextEncoder().encode(source).length > limit) throw Error('File exceeds 1 MiB.')
  let raw
  try { raw = JSON.parse(source) } catch { throw Error('Invalid JSON. Check brackets, quotes and commas.') }
  if (!record(raw) || raw.version !== 2 || !Array.isArray(raw.tasks) || !Array.isArray(raw.effects))
    throw Error('Expected a v2 trace with tasks and effects arrays.')
  if (!raw.tasks.length || raw.tasks.length > 500 || raw.effects.length > 2000)
    throw Error('Use 1–500 tasks and up to 2,000 effects.')
  const ids = new Set()
  const tasks = raw.tasks.map((t,i) => {
    if (!record(t) || !identifier(t.id) || ids.has(t.id) || !Array.isArray(t.targets) ||
        !t.targets.length || t.targets.length > 100 || !t.targets.every(identifier) || !quantity(t.units))
      throw Error('Invalid task '+(i+1)+'. Check unique ID, targets and positive integer units.')
    ids.add(t.id)
    return { id:t.id, targets:t.targets, units:t.units }
  })
  const effects = raw.effects.map((e,i) => {
    if (!record(e) || !identifier(e.task) || !identifier(e.agent) || !identifier(e.target) || !quantity(e.units))
      throw Error('Invalid effect '+(i+1)+'. Provide task, agent, target and positive integer units.')
    return { task:e.task, agent:e.agent, target:e.target, units:e.units }
  })
  return {version:2,tasks,effects}
}

export function evaluate({tasks,effects}) {
  const known = new Set(tasks.map(t => t.id))
  const counts = new Map()
  const assignments = new Map()
  const unexpected = []
  for (const e of effects) {
    counts.set(e.target,(counts.get(e.target) || 0)+1)
    if (!known.has(e.task)) unexpected.push(e)
    const list = assignments.get(e.task) ?? []
    list.push(e)
    assignments.set(e.task,list)
  }
  const checks = tasks.map(t => {
    const writes = assignments.get(t.id) ?? []
    const issues = new Set()
    if (!writes.length) issues.add('Missing effect')
    if (writes.length > 1) issues.add('Repeated task')
    for (const e of writes) {
      if (!t.targets.includes(e.target)) issues.add('Unexpected target '+e.target)
      if (counts.get(e.target) > 1) issues.add('Duplicate target '+e.target)
      if (e.units !== t.units) issues.add('Expected '+t.units+' units, observed '+e.units)
    }
    return {task:t.id, issues:[...issues], writes}
  })
  const valid = checks.filter(r => !r.issues.length).length
  return {passed:valid===tasks.length && !unexpected.length, valid, total:tasks.length,
    duplicates:effects.length-counts.size, unexpected, checks}
}
