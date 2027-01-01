// A customer support agent that tries to avoid duplicate refunds after a timeout.
// No evaluator imports. Replace this decision with your own application logic.
export default async function decide({ event }) {
  return event === 'new' ? 'send' : 'lookup'
}
