import test from 'node:test'
import assert from 'node:assert/strict'
import { matchLogs } from '../public/rules.js'
import { metrics, api } from '../engine.js'
import http from 'node:http'
test('log evidence includes source line and count', () => {
  assert.deepEqual(matchLogs('OK\nWARN Backpressure\nbackpressure'), [
    { id: 0, hits: 2, line: 2, snippet: 'WARN Backpressure' },
  ])
  assert.equal(matchLogs('all good').length, 0)
  assert.equal(matchLogs('Checkpoint 27 expired\nJava heap space\nrecords-lag-max').length, 3)
})
test('Prometheus and model integration against local HTTP fixture', async (t) => {
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://localhost')
    if (u.pathname === '/model')
      return res.end(JSON.stringify({ choices: [{ message: { content: '已分析' } }] }))
    const q = u.searchParams.get('query')
    const metric = { instance: 'worker:9100', job: 'node' }
    const result =
      q === 'up'
        ? [{ metric, value: [0, '1'] }]
        : q.startsWith('ALERTS')
          ? []
          : [{ metric, values: [[Number(u.searchParams.get('end')), '93']] }]
    res.end(JSON.stringify({ status: 'success', data: { result } }))
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const base = 'http://127.0.0.1:' + server.address().port
  const { nodes, list } = await metrics(base, 1)
  assert.equal(nodes[0].mem.at(-1), 93)
  assert.equal(nodes[0].cpu[0], null)
  assert.deepEqual(
    list.map((r) => r.id),
    [9, 10],
  )
  process.env.AI_URL = base + '/model'
  process.env.AI_MODEL = 'test'
  delete process.env.AI_KEY
  assert.equal((await api('ask', { prompt: '故障' })).answer, '已分析')
})
