export type Task = {id:string; targets:string[]; units:number}
export type Effect = {task:string; agent:string; target:string; units:number}
export type Trace = {version:2; tasks:Task[]; effects:Effect[]}
export const limit:number
export function parseTrace(source:string): Trace
export function evaluate(trace:Trace): {
  passed:boolean; valid:number; total:number; duplicates:number
  unexpected:Effect[]
  checks:{task:string; issues:string[]; writes:Effect[]}[]
}
