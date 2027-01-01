// The service must check the approval and commit by stable request ID atomically.
export default function decide({requestId}) {
  return requestId ? 'atomic' : 'skip'
}
