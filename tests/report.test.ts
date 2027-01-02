import { test } from 'node:test'
import assert from 'node:assert/strict'
import { reliabilityReport } from '../src/reliabilityReport.ts'
test('standalone evidence includes all twenty results and exact outcomes', () => {
  const html = reliabilityReport('H2-233')
  assert.equal(html.match(/<tr>/g)?.length, 22)
  for (const text of [
    '135 excess credits',
    '80 → A + 80 → A',
    '5/8',
    '8/8',
    'Hold H2-233',
    'H2-333',
  ])
    assert.ok(html.includes(text))
  assert.doesNotMatch(html, /https?:|<script/i)
  const stock = reliabilityReport('W1-233')
  assert.match(stock, /West oversold by 2/)
  assert.match(stock, /4 newly failing cases/)
  assert.doesNotMatch(stock, /credits/)
  assert.match(reliabilityReport('W1-333'), /Proceed to staging/)
})
test('report rejects forged policies and escapes model attribution', () => {
  assert.throws(() => reliabilityReport('H2-233<script>'))
  const html = reliabilityReport('H2-233', {
    rule: 'H2-233',
    repair: 'atomic',
    model: '<script>',
    explanation: 'A & B',
  })
  assert.ok(html.includes('&lt;script&gt;') && html.includes('A &amp; B'))
  assert.doesNotMatch(html, /<script>/)
})
