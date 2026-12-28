import { useState } from 'react'
import { FileJson } from 'lucide-react'
import sample from '../examples/notifications.json'
import {parseTrace, evaluate, limit} from './trace.mjs'

export function TraceAudit(){
 const [source,setSource]=useState('')
 const [report,setReport]=useState<ReturnType<typeof evaluate>>()
 const [error,setError]=useState('')
 function update(value:string){
  setSource(value)
  setError('')
  setReport(undefined)
 }
 function run(value:string){
  try{
    const trace=parseTrace(value)
    setReport(evaluate(trace))
    setError('')
  } catch(e){
    setReport(undefined)
    setError(e instanceof Error?e.message:'Could not audit trace.')
  }
 }
 return <div className="importer">
 <p>Compare expected tasks with committed tool actions. Use anonymous IDs. The trace stays in your browser.</p>
 <div className="traceActions">
 <label className="outline"><FileJson/>Open JSON<input type="file" accept=".json,application/json" onChange={async e=>{
  const file=e.target.files?.[0]
  e.target.value=''
  if(!file)return
  update('')
  if(file.size>limit){setError('File exceeds 1 MiB.');return}
  try { const data=await file.text();update(data);run(data) }
  catch{setError('Could not read file.')}
 }}/></label>
 <button className="outline" onClick={()=>{const s=JSON.stringify(sample,null,2);update(s);run(s)}}>Load example</button>
 </div>
 <textarea aria-label="Trace JSON" spellCheck={false} value={source} placeholder="Paste a v2 trace or load the notification example" onChange={e=>update(e.target.value)}/>
 <button className="primary" disabled={!source.trim()} onClick={()=>run(source)}>Audit actions</button>
 {error&&<p role="alert" className="red">{error}</p>}
 {report&&<section className="findings" aria-live="polite">
 <h3 className={report.passed?'green':'red'}>{report.passed?'Passed':'Failed'} · {report.valid}/{report.total} tasks correct</h3>
 {report.unexpected.map((e,i)=><p key={i} className="red">Unexpected task {e.task} by {e.agent} → {e.target}</p>)}
 {report.checks.map(c=><div key={c.task}><strong>{c.task}</strong>
 <small className={c.issues.length?'red':'green'}>{c.issues.join(' · ')||'Passed'}</small>
 {c.writes.map((e,i)=><small key={i}>{e.agent} → {e.target} × {e.units}</small>)}</div>)}
 </section>}
 </div>
}
