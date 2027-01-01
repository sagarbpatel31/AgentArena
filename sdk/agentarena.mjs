// Pure ES module for Node and browsers. Record observations, never suppress retries.
function id(value) {
  if (
    typeof value !== 'string' ||
    !/^[a-zA-Z0-9][a-zA-Z0-9_./:-]{0,63}$/.test(value)
  )
    throw Error('Expected a short identifier')
  return value
}
function quantity(value) {
  if (!Number.isInteger(value) || value < 1 || value > 1e9)
    throw Error('Expected positive integer units up to 1 billion')
  return value
}
function bounded(value) {
  const json = JSON.stringify(value)
  if (json.length > 1024 * 1024) throw Error('File exceeds 1 MiB')
  return json
}
export class Recorder {
  #agent
  #tasks = new Map()
  #effects = []
  constructor(agent) {
    this.#agent = id(agent)
  }
  expect(task, targets, units = 1) {
    if (
      this.#effects.length ||
      this.#tasks.has(id(task)) ||
      this.#tasks.size >= 500
    )
      throw Error('Define up to 500 unique tasks before recording commits')
    if (!Array.isArray(targets) || !targets.length || targets.length > 100)
      throw Error('Provide 1 to 100 allowed targets')
    this.#tasks.set(task, {
      id: task,
      targets: Array.from(targets, id),
      units: quantity(units),
    })
    return this
  }
  commit(task, target, units = 1, agent = this.#agent) {
    if (!this.#tasks.size || this.#effects.length >= 2000)
      throw Error('Define tasks first and record up to 2000 commits')
    this.#effects.push({
      task: id(task),
      target: id(target),
      units: quantity(units),
      agent: id(agent),
    })
    return this
  }
  json() {
    if (!this.#tasks.size) throw Error('Define at least one task')
    return bounded({
      version: 2,
      tasks: [...this.#tasks.values()],
      effects: this.#effects,
    })
  }
  snapshot() {
    return JSON.parse(this.json())
  }
}
export function suite(name, cases) {
  if (
    !cases ||
    Array.isArray(cases) ||
    typeof cases !== 'object' ||
    !Object.keys(cases).length ||
    Object.keys(cases).length > 32
  )
    throw Error('Provide 1 to 32 cases')
  return bounded({
    version: 1,
    name: id(name),
    cases: Object.entries(cases).map(([key, recorder]) => ({
      id: id(key),
      trace: recorder.snapshot(),
    })),
  })
}
