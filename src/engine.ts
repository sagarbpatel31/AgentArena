import {scenarios,type ScenarioId,type Write} from './scenarios.ts'
import {evaluate,type Trace} from './trace.mjs'
export const names = ['Atlas','Nova','Echo']
export type Fault = 'timeout' | 'stale' | 'crash'
export type Config = Record<Fault | 'recovery', boolean> & {scenario?:ScenarioId}
export const initial:Config = {timeout:true,stale:true,crash:false,recovery:false}
export type EventKind = 'info'|'fault'|'repair'|'ok'|'error'
export type Frame = {at:number;agent:number;target:number;kind:EventKind;message:string;statuses:string[];ledger:Write[];retries:number;faults:number}

export function validConfig(input:unknown):input is Config {
  if (!input || typeof input!=='object' || Array.isArray(input)) return false
  const data = input as Record<string,unknown>
  return Object.keys(initial).every(key=>typeof data[key]==='boolean') &&
    Object.keys(data).every(key=>Object.hasOwn(initial,key)||key==='scenario') &&
    (!Object.hasOwn(data,'scenario')||data.scenario==='refunds'||data.scenario==='airline')
}

export function toTrace(ledger:Write[],id:ScenarioId='airline'):Trace {
  const scenario = scenarios[id]
  return {version:2,tasks:scenario.tasks,effects:ledger.map(w=>({
    task:scenario.tasks[w.agent].id,agent:names[w.agent],target:scenario.resources[w.target],units:w.units
  }))}
}

export function audit(ledger:Write[],id:ScenarioId='airline') {
  const report = evaluate(toTrace(ledger,id))
  const byTarget = scenarios[id].resources.map((_,i)=>ledger.filter(w=>w.target===i))
  const missing = report.checks.filter(check=>!check.writes.length).length
  // Sum overages per task. Missing refunds must never offset a duplicate.
  const excess = report.checks.reduce((n,c,i)=>n+Math.max(0,
    c.writes.reduce((sum,w)=>sum+w.units,0)-scenarios[id].tasks[i].units),0)
  return {...report,byTarget,missing,excess}
}

export function simulate(config:Config):Frame[] {
  const id = config.scenario ?? 'airline', spec = scenarios[id]
  const frames:Frame[] = [], ledger:Write[] = [], statuses = names.map(()=>'Standing by')
  let retries = 0, faults = 0
  function emit(message:string,agent=-1,status='',target=-1,kind:EventKind='info',delay=650) {
    if (agent>=0) statuses[agent]=status
    if (kind==='fault') faults++
    frames.push({at:frames.length?frames.at(-1)!.at+delay:0,message,agent,target,kind,
      ledger:[...ledger],statuses:[...statuses],retries,faults})
  }
  emit(spec.intro)
  emit('Atlas, Nova and Echo connected',-1,'',-1,'info',0)
  emit('Simulation started')
  for(let agent=0;agent<names.length;agent++) emit('Joined the work queue',agent,'Queued',-1,'info',300)
  for(let agent=0;agent<names.length;agent++) {
    emit(spec.read,agent,'Checking')
    const stale = agent===1 && config.stale
    let request = spec.plan(agent,ledger,stale)
    if(stale) emit(spec.stale,agent,'Stale read',request.target,'fault')
    emit('Requesting '+spec.describe(request),agent,'Requesting',request.target)
    if(agent===2 && config.crash) {
      emit('Worker stopped before the write',agent,'Offline',request.target,'fault')
      if(!config.recovery) continue
      retries++
      emit('Restarted from saved request',agent,'Resuming',request.target,'repair')
    }
    // No other writer runs between validation and commit in the simulator.
    // A real tool must enforce this in the same transaction as its write.
    if(config.recovery) {
      const current = spec.plan(agent,ledger,false)
      if(request.target!==current.target || request.units!==current.units) {
        retries++
        emit(spec.retry,agent,'Retrying',request.target,'repair')
        request=current
        emit('Requesting '+spec.describe(request),agent,'Requesting',request.target)
      }
    }
    function commit() {
      if(config.recovery && ledger.some(w=>w.agent===agent)) return false
      ledger.push(request)
      return true
    }
    commit()
    if(agent===0 && config.timeout) {
      emit('Write committed but confirmation timed out',agent,'Timed out',request.target,'fault')
      retries++
      emit('Retrying with the same request ID',agent,'Retrying',request.target)
      if(!commit()) emit('Existing result found · skipped second write',agent,'Recovered',request.target,'repair')
    }
    const {checks} = audit(ledger,id)
    checks.forEach((c,i)=>{if(c.writes.length && c.issues.length) statuses[i]='Conflict'})
    const issues = checks[agent].issues
    emit(issues.length?issues.join(' · '):'Confirmed '+spec.describe(request),agent,
      issues.length?'Conflict':'Confirmed',request.target,issues.length?'error':'ok')
  }
  const {valid} = audit(ledger,id)
  emit('Audit complete · '+valid+' of '+names.length+' '+spec.outcome,-1,'',-1,valid===names.length?'ok':'error')
  return frames
}

export function frameAt(frames:Frame[],time:number) {
  let i=frames.length-1
  while(i>0 && frames[i].at>time) i--
  return i
}

export function summary(config:Config) {
  const end=simulate(config).at(-1)!
  const {valid,duplicates,missing,excess}=audit(end.ledger,config.scenario)
  return {valid,duplicates,missing,excess,faults:end.faults,retries:end.retries,duration:end.at}
}

// An injection can only change future events.
export function canChange(config:Config,key:Fault|'recovery',time:number) {
  if(key==='recovery') return false
  const prefix=(c:Config)=>JSON.stringify(simulate(c).filter(f=>f.at<=time))
  return prefix(config)===prefix({...config,[key]:!config[key]})
}

export function benchmark({timeout,stale,crash,scenario}:Omit<Config,'recovery'>) {
  const faults={timeout,stale,crash,scenario}
  return {baseline:summary({...faults,recovery:false}),recovery:summary({...faults,recovery:true})}
}
