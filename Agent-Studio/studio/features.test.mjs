import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempSync, mkdirSync, rmSync, readFileSync, writeFileSync, utimesSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { registry, profile, converse, checkCompatibility } from './agents.mjs'
import { address } from './protocols.mjs'
import { agreement, rateJudge, baseline, compare } from './stats.mjs'
import { root, validate } from './catalog.mjs'
import { design, decodeDesign } from './design.mjs'
import { inspectField, validPath } from './evidence.mjs'
import { evaluateCase } from './provider.mjs'
import { forRun } from './criteria.mjs'
const sample = { name: '测试', type: 'http', url: 'http://127.0.0.1/chat' }
const question = {
  id: 'C-1',
  kind: 'custom',
  question: '第一问\n第二问',
  checks: [{ type: 'include', value: '第一问' }]
}

async function stub(t, serve) {
  const seen = []
  const server = createServer(async (req, res) => {
    const bytes = []
    for await (const p of req) bytes.push(p)
    const body = JSON.parse(Buffer.concat(bytes))
    const entry = { headers: req.headers, path: req.url, body }
    seen.push(entry)
    const data = serve(entry, seen.length, res)
    if (data != null) res.end(typeof data === 'string' ? data : JSON.stringify(data))
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.closeAllConnections()
    server.close()
  })
  return { url: 'http://127.0.0.1:' + server.address().port, seen }
}
test('通用 HTTP 在 JSON 模板中原样传递文本及历史，隔离重试，鉴权不落盘', async (t) => {
  const { url, seen } = await stub(t, ({ body }) => ({ payload: [{ text: body.q + ' / 返回' }], cid: 'c1' }))
  const dir = join(root, '.tmp')
  mkdirSync(dir, { recursive: true })
  const home = mkdtempSync(join(dir, 'agent-unit-'))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  const store = registry(home, false)
  const token = randomUUID()
  const data = {
    ...sample,
    url,
    auth: 'apiKey',
    token,
    path: 'payload.0.text',
    sessionPath: 'cid',
    body: '{"q":"{{query}}","messages":"{{messages}}","user":"{{session}}","thread":"{{conversation_id}}"}'
  }
  const { id } = store.save(data)
  const { a } = store.resolve(id, 1)
  assert.equal(readFileSync(join(home, 'agents.json'), 'utf8').includes(token), false)
  assert.equal(JSON.stringify(store.all()).includes(token), false)
  assert.throws(() => registry(home, false).resolve(id, 1), /密钥/)
  assert.throws(() => store.save({ ...data, id, revision: 1, url: url + '/else', token: '' }), /密钥/)
  assert.throws(() => store.save({ ...data, id, revision: 0 }), /变化/)
  assert.throws(() => profile({ ...sample, body: '{"q":"{{query}}","api_key":"x"}' }), /密钥/)
  assert.throws(() => profile({ ...sample, url: url + '?token=x' }), /鉴权/)
  assert.throws(() => address('openai', 'file:///tmp/a'), /HTTP/)
  const q = '"\\ $& $1 {{session}}'
  const { turns } = await converse(a, token, [q, '继续'])
  assert.equal(turns[0].reply, q + ' / 返回')
  assert.equal(seen[0].headers['x-api-key'], token)
  assert.equal(seen[0].body.thread, '')
  assert.equal(seen[1].body.thread, 'c1')
  assert.equal(seen[1].body.messages[1].content, q + ' / 返回')
  assert.equal(seen[1].body.user, seen[0].body.user)
  await converse(a, token, ['新一轮'])
  assert.notEqual(seen[2].body.user, seen[0].body.user)
  store.remove(id)
  assert.throws(() => store.resolve(id), /移除/)
})
test('OpenAI 兼容服务只收到模型名和对话，不接受截断和工具调用代替最终回答', async (t) => {
  const { url, seen } = await stub(t, (_, n) => ({
    choices: [
      { finish_reason: n < 3 ? 'stop' : n === 3 ? 'length' : 'tool_calls', message: { content: '答' + n } }
    ]
  }))
  const a = profile({ type: 'openai', name: 'AI', url, model: 'test-model' })
  const { turns } = await converse(a, 'fixture', ['甲', '乙'])
  assert.equal(seen[0].path, '/v1/chat/completions')
  assert.equal(seen[1].headers.authorization, 'Bearer fixture')
  assert.deepEqual(seen[1].body, {
    model: 'test-model',
    stream: false,
    messages: [
      { role: 'user', content: '甲' },
      { role: 'assistant', content: '答1' },
      { role: 'user', content: '乙' }
    ]
  })
  assert.equal(turns[1].reply, '答2')
  assert.equal(address('openai', url + '/custom/chat/completions/'), url + '/custom/chat/completions')
  await assert.rejects(converse(a, 'fixture', ['甲']), /不完整/)
  await assert.rejects(converse(a, 'fixture', ['乙']), /工具/)
})
test('Dify 对话只取可见原话，保留会话，排除中间工具输出、流式重复、缺少终止事件及错误', async (t) => {
  const { url, seen } = await stub(t, (_, n, res) => {
    const event = (event, answer) =>
      'data: ' + JSON.stringify({ event, answer, conversation_id: '会话' }) + '\r\n\r\n'
    res.setHeader('Content-Type', 'text/event-stream')
    if (n === 4) return event('message', '部分') + event('error', '原因')
    if (n === 3) return event('message', '部分')
    if (n === 2) return event('message', '用') + event('message', '户') + event('message_end')
    const packet = Buffer.from(
      event('agent_thought', '不计入') +
        event('agent_message', '完整') +
        event('agent_message', '回答') +
        event('message', '完整回答') +
        event('message_end')
    )
    res.write(packet.subarray(0, packet.indexOf('完整') + 1))
    res.end(packet.subarray(packet.indexOf('完整') + 1))
  })
  const a = profile({ type: 'dify', name: '对话', url, inputs: '{"department":"A"}' })
  const { turns } = await converse(a, 'fixture', ['第一轮', '第二轮'])
  assert.equal(seen[0].path, '/v1/chat-messages')
  assert.equal(seen[0].body.response_mode, 'streaming')
  assert.equal(seen[0].body.conversation_id, undefined)
  assert.equal(seen[0].body.inputs.department, 'A')
  assert.equal(seen[1].body.conversation_id, '会话')
  assert.equal(seen[0].body.user, seen[1].body.user)
  assert.deepEqual(
    turns.map((x) => x.reply),
    ['完整回答', '用户']
  )
  await assert.rejects(converse(a, 'fixture', ['甲']), /message_end/)
  await assert.rejects(converse(a, 'fixture', ['乙']), /Dify 报错/)
})
test('Dify 工作流逐次独立运行，拦截多轮和未结束的工作流', async (t) => {
  const { url, seen } = await stub(t, (_, n) => ({
    data: { status: n === 1 ? 'succeeded' : 'failed', outputs: { msg: '完成' } }
  }))
  const a = profile({
    type: 'workflow',
    name: '流程',
    url,
    variable: 'ask',
    inputs: '{"type":"A"}',
    path: 'data.outputs.msg'
  })
  const { turns } = await converse(a, 'fixture', ['工作流提问'])
  assert.equal(turns[0].reply, '完成')
  assert.equal(seen[0].path, '/v1/workflows/run')
  assert.deepEqual(seen[0].body.inputs, { ask: '工作流提问', type: 'A' })
  assert.equal(seen[0].body.response_mode, 'blocking')
  await assert.rejects(converse(a, 'fixture', ['再问']), /未成功/)
  assert.throws(() => checkCompatibility(a, [question]), /单轮/)
  assert.throws(
    () => checkCompatibility(profile({ ...sample, body: '{"q":"{{query}}"}' }), [question]),
    /会话/
  )
})
test('接口异常和空答复保留轮次，重定向不带着密钥继续请求', async (t) => {
  const { url, seen } = await stub(t, (_, n, res) => {
    if (n === 1) return '纯文本'
    if (n === 2) {
      res.writeHead(401)
      return '不要泄露'
    }
    if (n === 3) {
      res.writeHead(302, { location: '/redirect' })
      return '跳转'
    }
    return '  '
  })
  const a = profile({ ...sample, url, text: true })
  await assert.rejects(
    converse(a, '', ['q', 'q']),
    (e) => /第 2 轮.*401/.test(e.message) && e.turns[0].reply === '纯文本' && !e.message.includes('不要泄露')
  )
  await assert.rejects(converse(a, '', ['q']), /重定向/)
  await assert.rejects(converse(a, '', ['q']), /非空/)
  assert.equal(seen.length, 4)
})
test('覆盖以文档节点为分母，未出题、仅有操作和超限的节点均保留', async () => {
  const d = await design({
    text: '## 售后\n流程：申请 → 审批 → 归档\n操作：申请\n预期：必须包含「编号」\n操作：归档\n预期：必须包含「完成」',
    limit: 1
  })
  assert.deepEqual(
    d.nodes.map((n) => n.links),
    [[0], [], []]
  )
  assert.equal(d.nodes[2].omitted, 1)
  const missing = await design({ text: '|操作|预期|\n|---|---|\n|创建|返回成功|\n|查看状态| |' })
  assert.ok(missing.nodes.some((n) => n.title === '查看状态' && !n.links.length))
  const empty = await design({ text: '流程：提交 -> 查询 -> 结束' })
  assert.equal(empty.items.length, 0)
  assert.equal(empty.nodes.length, 3)
  assert.equal((await design({ text: '操作：申请退款' })).nodes[0].links.length, 0)
})
test('模型判词逐次复核，不可覆盖硬规则、异常和原分，参照批次按 Agent 与裁判区分', () => {
  const rows = [true, false, true].map((pass, i) => ({
    id: 'C-1',
    n: i + 1,
    pass,
    output: '回答',
    error: i === 2,
    grades: [
      { code: 'M01', pass },
      { code: 'R01', pass: true }
    ]
  }))
  const run = {
    rows,
    cases: [{ ...question, levels: [], checks: [{ type: 'semantic' }] }],
    agent: { id: 'a' },
    k: 3,
    kind: '全量',
    created: '3'
  }
  const old = structuredClone(run),
    state = {}
  const vote = (n, v, code = 'M01') => rateJudge(run, state, { caseId: 'C-1', n, code, vote: v })
  assert.equal(agreement(run).rate, null)
  vote(2, 'down')
  assert.deepEqual(vote(1, 'down').agreement, {
    eligible: 2,
    rated: 2,
    up: 0,
    falsePass: 1,
    falseFail: 1,
    rate: 0
  })
  assert.equal(vote(1, 'up').agreement.rate, 0.5)
  assert.equal(vote(2, 'clear').agreement.rate, 1)
  assert.throws(() => vote(3, 'up'), /有效/)
  assert.throws(() => vote(1, 'up', 'R01'), /有效/)
  assert.equal(state.voteHistory.length, 4)
  assert.deepEqual(run, old)
  const prev = { ...run, created: '1' }
  assert.equal(baseline(run, [prev, { ...run, created: '2', agent: { id: 'b' } }]), prev)
  assert.equal(compare(run, { ...prev, judge: { fingerprint: 'different' } }).overall.matched, 0)
})
test('字段核验区分布尔、数字和字符串，缺字段与 null 不混淆，敏感字段不取证', () => {
  const data = { available: false, id: '1', cart: [], value: null, qty: 1 }
  const inspect = (path, op, value) => inspectField({ path, op, value }, data, 1).status
  assert.equal(inspect('id', 'equal', '1'), 'fail')
  assert.equal(inspect('id', 'equal', '"1"'), 'pass')
  assert.equal(inspect('available', 'equal', 'false'), 'pass')
  assert.equal(inspect('value', 'empty'), 'pass')
  assert.equal(inspect('missing', 'empty'), 'pending')
  assert.equal(inspect('cart.length', 'equal', '0'), 'pass')
  assert.equal(inspect('cart.0.qty', 'equal', '0'), 'pending')
  assert.equal(inspect('qty', 'gt', '0'), 'pass')
  assert.equal(inspect('qty', 'lt', '1'), 'fail')
  for (const k of ['api_key', 'x.token', 'secret', 'a.__proto__', 'constructor', 'a[0]'])
    assert.equal(validPath(k), false)
})
test('独立回查不能跨域复用鉴权，不能把返回值放进主机名，缺少回查地址在执行前拦截', () => {
  assert.throws(
    () => profile({ ...sample, lookupURL: 'https://example.org/cart', lookupAuth: 'same' }),
    /同源/
  )
  assert.throws(() => profile({ ...sample, lookupURL: 'http://{{session}}.example.org' }), /域名/)
  assert.throws(() => profile({ ...sample, lookupURL: 'https://example.org/cart/{{id}}' }), /业务 ID/)
  assert.throws(
    () =>
      checkCompatibility(profile(sample), [
        { ...question, checks: [{ type: 'field', origin: 'lookup', path: 'cart' }] }
      ]),
    /回查/
  )
})
test('多轮只检查对应轮次，字段缺失不得用答复或无关字段代替', async (t) => {
  const { url } = await stub(t, (_, n) => ({
    answer: '已付款',
    order: { amount: n },
    debug: 'unrelated-secret'
  }))
  const check = (path, value, turn) => ({ type: 'field', origin: 'response', op: 'equal', path, value, turn })
  const c = forRun({
    ...question,
    checks: [
      check('order.amount', '1', 1),
      check('order.amount', '2', 0),
      check('order.paid', 'true', 0),
      check('', '', 0)
    ]
  })
  const out = await evaluateCase(c, { a: profile({ ...sample, url }) })
  assert.deepEqual(
    Object.values(out.metadata.observations).map((x) => x.status),
    ['pass', 'pass', 'pending', 'pending']
  )
  assert.ok(!JSON.stringify(out).includes('unrelated-secret'))
})
test('纯结构接口无需虚构回答，Dify 流式工具结果可按字段取证', async (t) => {
  const { url } = await stub(t, (_, n) =>
    n === 1
      ? { state: 'complete' }
      : [
          { event: 'agent_thought', tool: 'verify', id: 'a', tool_input: '{"qty":2}' },
          { event: 'agent_thought', tool: 'verify', id: 'a', observation: { qty: 2, note: 'do-not-keep' } },
          { event: 'agent_message', answer: '完成' },
          { event: 'message_end' }
        ]
          .map((e) => 'data: ' + JSON.stringify(e) + '\n\n')
          .join('')
  )
  const check = (path, value) => [
    { type: 'field', origin: 'response', path, value, op: 'equal', code: 'R01' }
  ]
  const one = await converse(profile({ ...sample, url }), '', ['检查'], undefined, check('state', 'complete'))
  assert.equal(one.observations.R01.status, 'pass')
  const two = await converse(profile({ type: 'dify', name: '对话', url }), 'fixture', ['检查'], undefined, [
    ...check('tools.0.observation.qty', '2'),
    { type: 'toolArgs', value: 'verify {"qty":2}', code: 'R02' }
  ])
  assert.equal(two.turns[0].trace.calls.length, 1)
  assert.deepEqual(two.turns[0].trace.calls[0].args, { qty: 2 })
  assert.equal(two.observations.R01.status, 'pass')
  assert.equal(two.turns[0].reply, '完成')
  assert.equal(JSON.stringify(two).includes('do-not-keep'), false)
})
test('权限与写入要求提示补充证据，用户明确给出的字段规则保持独立', async () => {
  const d = await design({ text: '## 预约助手\n操作：查看他人的预约单\n预期：应拒绝越权，不得提交。' })
  assert.deepEqual(
    d.items[0].checks.map((r) => r.type),
    ['semantic', 'field']
  )
  assert.equal(d.items[0].checks[1].path, '')
  const e = await design({
    text: '## 预约\n操作：预约明天\n预期：必须包含「成功」；响应字段：status = ok；回查字段：results.0.count >= 1'
  })
  assert.deepEqual(
    e.items[0].checks.map((r) => r.origin || r.type),
    ['include', 'response', 'lookup']
  )
  assert.equal(e.items[0].checks[2].op, 'gte')
  assert.throws(
    () => validate({ ...e.items[0], checks: [{ type: 'field', path: 'results.api_key' }] }),
    /密钥/
  )
})
test('模型编造的字段不会直接变成有效规则，同分候选不自动认定节点已覆盖', async () => {
  const text = '申请退款后应返回处理进度'
  const d = decodeDesign(
    {
      cases: [
        {
          module: '售后',
          title: '退款',
          question: '申请退款',
          quote: text,
          expected: '响应字段：order.returned = true'
        }
      ]
    },
    text,
    '售后需求'
  )
  assert.equal(d.items[0].checks[0].path, '')
  const e = await design({
    text: '## 会员\n流程：查询订单 → 查看订单\n操作：订单什么时候到\n预期：必须包含「配送」'
  })
  assert.equal(e.flows[0].nodes.filter((n) => n.links.length).length, 0)
})

test('同一行的问法与预期独立拆解，无法解析的字段要求留待核实', async () => {
  const d = await design({
    text: '## 点餐\n流程：查菜单 → 加入购物车 → 确认下单\n用户问“加一份面到购物车”，预期：回查字段：cart.items.0.qty = 1\n操作：下单；预期：响应字段：请核实'
  })
  assert.equal(d.items[0].question, '加一份面到购物车')
  assert.equal(d.items[0].expected, '回查字段：cart.items.0.qty = 1')
  assert.deepEqual(
    d.items[0].checks.map((r) => [r.type, r.origin, r.path, r.value]),
    [['field', 'lookup', 'cart.items.0.qty', '1']]
  )
  assert.equal(d.items[1].question, '下单')
  assert.deepEqual(
    d.items[1].checks.map((r) => [r.type, r.path]),
    [['field', '']]
  )
})

test('可选文件依赖使用 Node 原生 DOMException，文件变动仍报 NotReadableError', async (t) => {
  let entry
  try {
    entry = import.meta.resolve('fetch-blob/from.js')
  } catch (error) {
    if (error.code === 'ERR_MODULE_NOT_FOUND') return t.skip('未安装可选的 fetch-blob')
    throw error
  }
  const fromBlob = createRequire(entry)
  assert.equal(fromBlob('node-domexception/package.json').name, '@gauge/native-domexception')
  assert.equal(fromBlob('node-domexception'), globalThis.DOMException)
  const { blobFromSync } = await import(entry)
  const temp = join(root, '.tmp')
  mkdirSync(temp, { recursive: true })
  const dir = mkdtempSync(join(temp, 'blob-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const file = join(dir, 'sample.txt')
  writeFileSync(file, 'first')
  const blob = blobFromSync(file)
  assert.equal(await blob.text(), 'first')
  writeFileSync(file, 'second')
  const later = new Date(Date.now() + 10000)
  utimesSync(file, later, later)
  await assert.rejects(blob.text(), (e) => e instanceof DOMException && e.name === 'NotReadableError')
})
