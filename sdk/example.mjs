import { Recorder, suite } from './agentarena.mjs'

const refunds = new Recorder('worker').expect('refund', ['order-42'], 50)
const delivery = new Recorder('worker').expect('receipt', ['inbox-42'])

// The retry is fixed, but no receipt was committed.
refunds.commit('refund', 'order-42', 50)
console.log(suite('After', { refunds, delivery }))
