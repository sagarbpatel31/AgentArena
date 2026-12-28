import type { Task } from './trace.mjs'

export type ScenarioId = 'airline' | 'refunds'
export type Write = { agent:number; target:number; units:number }
export type Scenario = {
  title:string; description:string; hub:string; resources:string[]
  tasks:Task[]; intro:string; stale:string; retry:string; read:string
  metric:string; duplicates:string; success:string; outcome:string
  describe:(w:Write)=>string
  plan:(agent:number,ledger:Write[],stale:boolean)=>Write
}

const seats = ['12A','12B','12C']
const orders = ['R-101','R-102','R-103']
const approved = [50,40,20]
export const scenarios:Record<ScenarioId,Scenario> = {
  airline: {
    title:'Airline booking', description:'Three agents compete for the last three seats. Test how they handle failures.',
    hub:'Booking API', resources:seats,
    tasks:['traveler-1','traveler-2','traveler-3'].map(id=>({id,targets:seats,units:1})),
    intro:'Flight AA 204 loaded · 3 seats available', stale:'Outdated snapshot still lists 12A as free',
    read:'Checking seat inventory', retry:'Seat taken · refreshing inventory',
    metric:'Unique bookings', duplicates:'Duplicate tickets', success:'All travelers seated', outcome:'travelers have a unique seat',
    describe:write=>'seat '+seats[write.target],
    plan:(agent,ledger,stale)=>({agent,target:stale?0:seats.findIndex((_,i)=>!ledger.some(w=>w.target===i)),units:1})
  },
  refunds: {
    title:'Customer refunds', description:'Three agents issue simulated credits. Catch double refunds and outdated approvals.',
    hub:'Refund API', resources:orders,
    tasks:orders.map((order,i)=>({id:'case-'+(i+1),targets:[order],units:approved[i]})),
    intro:'Refund batch loaded · 110 credits approved',
    stale:'Cached approval says 80 credits · current approval is 40',
    read:'Checking approved refund', retry:'Approval changed · fetching current amount',
    metric:'Correct refunds', duplicates:'Duplicate refunds', success:'All refunds match approvals', outcome:'refunds match approvals',
    describe:write=>write.units+' credits for '+orders[write.target],
    plan:(agent,_ledger,stale)=>({agent,target:agent,units:stale?80:approved[agent]})
  }
}
