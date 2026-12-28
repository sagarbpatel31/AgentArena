export const names = ['Atlas', 'Nova', 'Echo']
export const seats = ['12A', '12B', '12C']
export type Fault = 'timeout' | 'stale' | 'crash'
export type Config = Record<Fault | 'recovery', boolean>
export const initial: Config = {
  timeout: true,
  stale: true,
  crash: false,
  recovery: false,
}
export type EventKind = 'info' | 'fault' | 'repair' | 'ok' | 'error'
export type Booking = { agent: number; seat: number }
export type Frame = {
  at: number
  agent: number
  seat: number
  kind: EventKind
  message: string
  statuses: string[]
  ledger: Booking[]
  retries: number
  faults: number
}
export function validConfig(input: unknown): input is Config {
  return (
    !!input &&
    typeof input === 'object' &&
    Object.keys(input).length === 4 &&
    Object.keys(initial).every(
      (key) => typeof (input as Record<string, unknown>)[key] === 'boolean',
    )
  )
}

// An acknowledgement is not evidence of success. Reconcile the actual ledger
// against both invariants: one ticket per traveler and one owner per seat.
export function audit(ledger: Booking[]) {
  const bySeat = seats.map((_, s) => ledger.filter((x) => x.seat === s))
  const byAgent = names.map((_, a) => ledger.filter((x) => x.agent === a))
  const valid = byAgent.filter(
    (rows) => rows.length === 1 && bySeat[rows[0].seat].length === 1,
  ).length
  const duplicates = ledger.length - bySeat.filter((rows) => rows.length).length
  return { valid, duplicates, bySeat, byAgent }
}

// Discrete-event simulation. Both policies see the same scheduled faults.
// The baseline trusts a cached read and has no idempotency check on retry.
export function simulate(config: Config): Frame[] {
  const frames: Frame[] = []
  const ledger: Booking[] = []
  const statuses = names.map(() => 'Standing by')
  let retries = 0,
    faults = 0
  function emit(
    message: string,
    agent = -1,
    status = '',
    seat = -1,
    kind: EventKind = 'info',
    delay = 650,
  ) {
    if (agent >= 0) statuses[agent] = status
    if (kind === 'fault') faults++
    frames.push({
      at: frames.length ? frames.at(-1)!.at + delay : 0,
      message,
      agent,
      seat,
      kind,
      ledger: [...ledger],
      statuses: [...statuses],
      retries,
      faults,
    })
  }
  const inventory = () =>
    seats.map((_, i) => i).filter((s) => !ledger.some((x) => x.seat === s))
  const cached = inventory()
  emit('Flight AA 204 loaded · 3 seats available')
  emit('Atlas, Nova and Echo connected', -1, '', -1, 'info', 0)
  emit('Simulation started')
  // All travelers enter before the first write. A stale reader can hold the
  // original snapshot across Atlas's commit, even if the ACK is delayed.
  for (let agent = 0; agent < names.length; agent++) {
    emit('Joined the reservation queue', agent, 'Queued', -1, 'info', 300)
  }
  for (let agent = 0; agent < names.length; agent++) {
    emit('Checking seat inventory', agent, 'Searching')
    const stale = agent === 1 && config.stale
    const observed = stale ? cached : inventory()
    let seat = observed[0]
    if (stale)
      emit(
        'Outdated snapshot still lists 12A as free',
        agent,
        'Stale read',
        seat,
        'fault',
      )
    emit('Requesting seat ' + seats[seat], agent, 'Requesting', seat)
    if (agent === 2 && config.crash) {
      emit(
        'Worker stopped before writing the ticket',
        agent,
        'Offline',
        seat,
        'fault',
      )
      if (!config.recovery) continue
      retries++
      emit('Restarted from saved request', agent, 'Resuming', seat, 'repair')
    }
    // The protected check and write run together with no intervening actor.
    if (config.recovery && !inventory().includes(seat)) {
      retries++
      emit(
        'Seat already taken · refreshing inventory',
        agent,
        'Retrying',
        seat,
        'repair',
      )
      seat = inventory()[0]
      emit('Requesting seat ' + seats[seat], agent, 'Requesting', seat)
    }
    const write = () => {
      if (config.recovery && ledger.some((row) => row.agent === agent))
        return false
      ledger.push({ agent, seat })
      return true
    }
    write()
    if (agent === 0 && config.timeout) {
      emit(
        'Ticket written but confirmation timed out',
        agent,
        'Timed out',
        seat,
        'fault',
      )
      retries++
      emit('Retrying with the same request ID', agent, 'Retrying', seat)
      if (!write())
        emit(
          'Existing ticket found · skipped second write',
          agent,
          'Recovered',
          seat,
          'repair',
        )
    }
    const conflict = audit(ledger).bySeat[seat].length > 1
    if (conflict)
      for (const row of ledger.filter((r) => r.seat === seat))
        statuses[row.agent] = 'Conflict'
    emit(
      conflict
        ? 'Duplicate ticket on ' + seats[seat]
        : 'Booked seat ' + seats[seat],
      agent,
      conflict ? 'Conflict' : 'Booked',
      seat,
      conflict ? 'error' : 'ok',
    )
  }
  const { valid } = audit(ledger)
  emit(
    'Audit complete · ' + valid + ' of 3 travelers have a unique seat',
    -1,
    '',
    -1,
    valid === 3 ? 'ok' : 'error',
  )
  return frames
}

export function frameAt(frames: Frame[], time: number) {
  let i = frames.length - 1
  while (i > 0 && frames[i].at > time) i--
  return i
}

export function summary(config: Config) {
  const end = simulate(config).at(-1)!
  const { valid, duplicates } = audit(end.ledger)
  return {
    valid,
    duplicates,
    faults: end.faults,
    retries: end.retries,
    duration: end.at,
  }
}

// Only allow changes that preserve the entire visible trace, including
// actor state and inventory, so time travel never rewrites a seen event.
export function canChange(config: Config, key: keyof Config, time: number) {
  if (key === 'recovery') return false
  const prefix = (c: Config) =>
    JSON.stringify(simulate(c).filter((f) => f.at <= time))
  return prefix(config) === prefix({ ...config, [key]: !config[key] })
}
export function benchmark({ timeout, stale, crash }: Pick<Config, Fault>) {
  const faults = { timeout, stale, crash }
  return {
    baseline: summary({ ...faults, recovery: false }),
    recovery: summary({ ...faults, recovery: true }),
  }
}
