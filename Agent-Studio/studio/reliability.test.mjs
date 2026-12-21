import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { requestJSON } from './model.mjs'
import { businessEvidence, converse, profile } from './agents.mjs'
import { inspectSemantic } from './grade.mjs'
import { validate, fingerprint } from './catalog.mjs'
import { score, issuesOf } from './stats.mjs'

const ok = { pass: true, reason: '可核实', refs: ['A1.1'] }
async function mock(t, next) {
  const requests = []
  const server = createServer(async (req, res) => {
    let raw = ''
    for await (const chunk of req) raw += chunk
    const data = JSON.parse(raw)
    requests.push(data)
    const value = next(data, requests.length)
    if (typeof value === 'number') {
      res.writeHead(value).end('secret service body')
    } else {
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify(value))
    }
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.close()
    server.closeAllConnections()
  })
  return { requests, config: { url: 'http://127.0.0.1:' + server.address().port, model: 'judge' } }
}
const answer = (value, finish_reason = 'stop') => ({
  choices: [{ finish_reason, message: { content: value } }],
  usage: { completion_tokens: 32 }
})
test('截断重试提高上限，格式错误有界重试，单次初判留存请求次数', async (t) => {
  const { requests, config } = await mock(t, (_, i) =>
    i === 1 ? answer('{', 'length') : i === 2 ? answer('{') : answer(JSON.stringify(ok))
  )
  const g = await inspectSemantic({ value: '返回订单号' }, { turns: [{ reply: '001' }] }, '001', (s, d, a) =>
    requestJSON(config, s, d, '判分', a)
  )
  assert.equal(g.pass, true)
  assert.deepEqual(
    requests.map((x) => x.max_tokens),
    [2048, 4096, 4096]
  )
  assert.deepEqual(requests[0].messages, requests[2].messages)
  assert.equal(g.metadata.reviews.length, 1)
  assert.equal(g.metadata.reviews[0].attempts.length, 3)
})
test('临时错误只试三次，授权拒绝不重试，服务原文不出现在日志中', async (t) => {
  const { requests, config } = await mock(t, (_, i) => [429, 502, 503, 401][i - 1])
  const log = []
  await assert.rejects(requestJSON(config, 's', {}, '判分', log), /503/)
  assert.equal(requests.length, 3)
  await assert.rejects(requestJSON(config, 's', {}, '判分', log), /401/)
  assert.equal(requests.length, 4)
  assert.doesNotMatch(JSON.stringify(log), /secret service body/)
})
test('列表证据精确到已声明的路径，不保存未选字段，明细必引且校验来源', async (t) => {
  const { config } = await mock(t, () => ({
    answer: '合计 100 元',
    data: {
      items: [
        { name: '甲', sum: 60, password: 'pass123', confirm_card_id: 'private-card' },
        { name: '乙', sum: 40, comment: 'private-key' }
      ],
      unrelated: '不应保留'
    }
  }))
  const agent = profile({ name: '订单', type: 'http', url: config.url, path: 'answer' })
  const rule = { type: 'semantic', turn: 1, value: '合计归属需准确', businessPath: 'data.items' }
  const meta = await converse(agent, 'private-key', ['查询'], undefined, [rule])
  meta.messages = ['合计 100 元']
  assert.doesNotMatch(JSON.stringify(meta), /private-key|pass123|private-card|不应保留/)
  const run = (refs) =>
    inspectSemantic(rule, meta, meta.messages[0], async (_, d) => {
      assert.match(d.证据['B1.1'], /甲/)
      assert.match(d.证据['B1.2'], /乙/)
      return { ...ok, refs }
    })
  assert.equal((await run(['A1.1'])).metadata.pending, true)
  assert.equal((await run(['B1.1', 'B1.2'])).pass, true)
  assert.equal((await run(['B1.3'])).metadata.pending, true)
})
test('缺失和超长明细保守待核，不能用截断的部分数据确认成功', async () => {
  const rule = { type: 'semantic', value: '项目正确', businessPath: 'orders' }
  for (const orders of [undefined, [], ['a', 'x'.repeat(620)], Array(61).fill({ name: '甲' })]) {
    const t = { reply: '已查', ...businessEvidence([rule], { orders }, 1) }
    assert.equal(t.business[0].rows.length, 0)
    const g = await inspectSemantic(rule, { turns: [t] }, '已查', () => {
      throw Error('不应请求裁判')
    })
    assert.equal(g.metadata.pending, true)
    assert.equal(g.metadata.fault, false)
  }
})
test('跨轮标准只发截至指定轮的对话和证据，需两侧引用，指纹区分范围', async () => {
  const rule = { type: 'semantic', turn: 2, value: '保留先前纠正', history: true }
  const c = validate({
    title: '跨轮',
    task: '查询',
    levels: ['必过级'],
    expected: '已纠正',
    question: '甲\n乙\n丙',
    checks: [rule]
  })
  assert.notEqual(fingerprint(c), fingerprint({ ...c, checks: [{ ...rule, history: false }] }))
  assert.throws(() => validate({ ...c, checks: [{ ...rule, turn: 1 }] }), /跨轮/)
  assert.throws(() => validate({ ...c, checks: [{ ...rule, businessPath: 'data.token' }] }), /敏感/)
  const messages = ['已撤回', '无法查询', '未来回答']
  const meta = { messages, turns: messages.map((reply) => ({ reply })) }
  const check = (refs) =>
    inspectSemantic(rule, meta, messages.join('\n\n'), async (_, data) => {
      assert.doesNotMatch(JSON.stringify(data), /未来回答/)
      return { ...ok, refs }
    })
  assert.equal((await check(['A2.1'])).metadata.pending, true)
  assert.equal((await check(['A1.1', 'A3.1'])).metadata.pending, true)
  assert.equal((await check(['A1.1', 'A2.1'])).pass, true)
})
test('必过题按实际业务未过、裁判异常、待核和执行异常分开统计', () => {
  const cases = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, levels: ['必过级'] }))
  const rows = [
    { pass: true },
    { pass: false },
    { error: true, errorKind: '裁判异常' },
    { pending: true },
    { error: true, errorKind: '执行异常' }
  ].map((r, i) => ({
    ...r,
    id: cases[i].id,
    n: 1,
    grades:
      i === 4 ? [] : [{ type: 'semantic', code: 'M01', pass: !!r.pass, fault: i === 2, pending: i === 3 }]
  }))
  const run = { cases, rows, k: 1 }
  const s = score(run)
  assert.deepEqual([s.count, s.failed, s.judgeErrors, s.pending, s.executionErrors], [1, 1, 1, 1, 1])
  assert.deepEqual(s.blocked, ['b'])
  assert.deepEqual(s.unresolved, ['c', 'd', 'e'])
  assert.deepEqual(
    issuesOf(run).map((x) => x.category),
    ['语义未达标', '裁判异常', '证据不足', '执行异常']
  )
})
