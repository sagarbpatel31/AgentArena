// A simple warehouse adapter with separate rules for new orders and retries.
export default function decide({ event, order }) {
  if (!order) throw Error('Use --inventory with this adapter')
  return event === 'new' ? 'send' : 'lookup'
}
