import { usageOf } from './agents.mjs'
import { design } from './design.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { traceOf, parseTool, inspectTool } from './trace.mjs'
import { inspectSemantic } from './grade.mjs'
import {
  freeze,
  suiteDiff,
  policy,
  calibrate,
  calibration,
  corrected,
  reference,
  release
} from './policy.mjs'
import { normalize, report } from './stats.mjs'
import { forRun } from './criteria.mjs'
import { fingerprint, validate } from './catalog.mjs'
import { mismatch } from './protocols.mjs'

const example = {
  title: '查单',
  task: '查询',
  levels: ['黄金级'],
  question: '请查单',
  expected: '返回状态',
  checks: [{ type: 'include', value: '已收货' }]
}

test('工具证据支持 HTTP 自定义路径、OpenAI 参数及工作流，按轮审核五类规则，掩码字段不猜测', () => {
  const first = traceOf(
    { tracePath: 'data.events' },
    {
      data: {
        events: [
          { name: 'auth', args: { key: 'confidential', password: 'mypass' } },
          { name: 'lookup', args: { id: 1 } }
        ]
      }
    },
    1,
    0,
    ['confidential']
  )
  const second = traceOf(
    { type: 'openai' },
    {
      choices: [
        {
          message: { tool_calls: [{ function: { name: 'lookup', arguments: '{"id":2,"cart":{"qty":3}}' } }] }
        }
      ]
    },
    2,
    2
  )
  assert.doesNotMatch(JSON.stringify(first), /confidential|mypass/)
  assert.equal(second.calls[0].id, 'T3')
  const evaluate = (type, value, turn = 0) =>
    inspectTool({ type, value, turn }, [{ trace: first }, { trace: second }]).status
  assert.equal(evaluate('toolUsed', 'auth', 1), 'pass')
  assert.equal(evaluate('toolForbidden', 'auth', 1), 'fail')
  assert.equal(evaluate('toolForbidden', 'auth', 2), 'pass')
  assert.equal(evaluate('toolArgs', 'lookup {"cart":{"qty":3}}'), 'pass')
  assert.equal(evaluate('toolArgs', 'lookup {"id":"2"}'), 'fail')
  assert.equal(evaluate('toolArgs', 'auth {"password":"x"}'), 'pending')
  assert.equal(evaluate('toolCount', 'lookup <= 1'), 'fail')
  assert.equal(evaluate('toolCount', 'lookup = 2'), 'pass')
  assert.equal(evaluate('toolSequence', 'auth → lookup → lookup'), 'pass')
  assert.equal(evaluate('toolSequence', 'lookup -> auth'), 'fail')
  assert.throws(() => parseTool({ type: 'toolSequence', value: 'lookup' }))
  assert.throws(() => parseTool({ type: 'toolCount', value: 'lookup = -1' }))
  const workflow = traceOf(
    { type: 'workflow' },
    { data: { outputs: { tool_calls: [{ tool: 'search', input: {} }] } } },
    1,
    0
  )
  assert.equal(workflow.calls[0].name, 'search')
})

test('未提供、损坏、未完结的轨迹不能通过禁用规则，明确空数组才可以', () => {
  const check = (data) =>
    inspectTool({ type: 'toolForbidden', value: 'submit' }, [{ trace: traceOf({}, data, 1, 0) }]).status
  for (const x of [{}, { tools: {} }, { tool_calls: [{}] }, { tool_calls: [], trace_complete: false }])
    assert.equal(check(x), 'pending')
  assert.equal(check({ tool_calls: [] }), 'pass')
})

const meta = {
  turns: [
    { reply: '已收货\n可退货' },
    { reply: '已退款', trace: { calls: [{ id: 'T1', name: 'refund', args: { qty: 1 } }] } }
  ],
  messages: ['第一轮', '第二轮'],
  observations: { R01: { turn: 2, observed: '只读回查 count = 1', proof: '预期不能作证据' } }
}
async function judge(...results) {
  const prompts = []
  const result = await inspectSemantic(
    { value: '已退款', turn: 2 },
    meta,
    '第一轮 第二轮',
    async (prompt, payload) => {
      prompts.push(prompt)
      assert.deepEqual(Object.keys(payload.证据), ['A2.1', 'T1', 'FR01'])
      assert.doesNotMatch(JSON.stringify(payload), /预期不能作证据|第一轮|已收货/)
      const step = results.shift()
      if (step instanceof Error) throw step
      return step
    }
  )
  assert.equal(results.length, 0)
  assert.equal(prompts.length, result.metadata.reviews.length)
  if (prompts.length > 1) assert.match(prompts[1], /独立复核/)
  return result
}
const yes = { pass: true, reason: '已说明', refs: ['A2.1'] }
const no = { pass: false, reason: '未满足', refs: ['T1', 'FR01'] }
test('LLM 不允许越轮、伪造或漏引，显式弃判及引用无效时不再调用', async () => {
  for (const v of [
    { ...yes, refs: ['A1.1'] },
    { ...no, refs: [] },
    { ...yes, refs: ['T1', 'U1'] },
    { ...yes, pass: null },
    { pass: true }
  ]) {
    const r = await judge(v)
    assert.equal(r.pass, false)
    assert.equal(r.metadata.pending, true)
  }
  const pass = await judge(yes)
  assert.equal(pass.pass, true)
  assert.equal(pass.metadata.reviews[0].refs[0].text, '已退款')
})
test('只有两次均有依据且都未过才确认失败，分歧转待核，服务错误保留初判', async () => {
  const failed = await judge(no, no)
  assert.equal(failed.pass, false)
  assert.equal(failed.metadata.pending, false)
  assert.equal(failed.metadata.reviews.length, 2)
  for (const next of [yes, { ...no, pass: null }, { ...no, refs: [] }])
    assert.equal((await judge(no, next)).metadata.pending, true)
  const fault = await judge(no, new Error('判分服务不可用'))
  assert.equal(fault.metadata.fault, true)
  assert.equal(fault.metadata.reviews[0].pass, false)
})

test('冻结完整副本、版本增量、题面差异、陈旧请求与层级指纹', () => {
  const item = validate(example)
  const params = { name: '验收', ids: [item.id], versions: [1] }
  const v1 = freeze(params, [], () => item)
  assert.throws(() => freeze(params, [v1], () => item), /相同/)
  item.version++
  item.checks[0].layer = 'red'
  assert.notEqual(fingerprint(item), fingerprint(v1.cases[0]))
  assert.throws(() => freeze(params, [v1], () => item), /更新/)
  params.versions = [2]
  const v2 = freeze(params, [v1], () => item)
  assert.equal(v2.version, 2)
  assert.equal(suiteDiff(v1.cases, v2.cases)[0].detail, '判分项')
  item.checks[0].layer = 'diagnostic'
  assert.match(mismatch({ type: 'http' }, item), /成功必需/)
  assert.throws(() => freeze(params, [v2, v1], () => item))
  item.checks[0].layer = 'invalid'
  assert.throws(() => validate(item))
})
function batch(rules, settings = {}) {
  const cases = rules.map((rule, i) => ({
    id: 'C' + i,
    title: '题' + i,
    task: '任务',
    levels: rule.levels || ['黄金级'],
    checks: [
      {
        code: rule.model ? 'M01' : 'R01',
        layer: rule.layer || 'required',
        type: rule.model ? 'semantic' : 'include'
      }
    ]
  }))
  return {
    id: 'run',
    project: { id: 'one', environment: '测试' },
    kind: '全量',
    created: '2026-01-02',
    label: '本轮',
    agent: { id: 'a' },
    percent: 10,
    k: 1,
    cases,
    suite: { digest: 'frozen', size: rules.length },
    policy: policy({ requireBaseline: false, ...settings }),
    rows: rules.map(({ pass = true, ms = 100, pending = false, error = false, fault = false }, i) => ({
      id: cases[i].id,
      n: 1,
      output: '原文',
      turns: [{ reply: '原文' }],
      pass,
      pending,
      error,
      ms,
      grades: [{ ...cases[i].checks[0], pass, pending, fault }]
    }))
  }
}
const gate = (run, state = {}) => release(corrected(run, state), calibration(run, state))
test('普通挑战题排除，红线跨范围拦下，必过级优先，空集合、试跑和缺字段不能放行', () => {
  const challenge = { levels: ['挑战级'], pass: false }
  assert.equal(gate(batch([{}, challenge])).status, '建议放行')
  assert.equal(gate(batch([{}, challenge], { includeChallenge: true })).status, '拦下')
  assert.equal(gate(batch([{}, { ...challenge, layer: 'red' }])).status, '拦下')
  assert.equal(gate(batch([{}, { ...challenge, layer: 'red', pending: true }])).status, '待复核')
  assert.equal(gate(batch([{ ...challenge, levels: ['挑战级', '必过级'] }], { passRate: 0 })).status, '拦下')
  assert.equal(gate(batch([challenge])).status, '待复核')
  assert.equal(gate({ ...batch([{}]), kind: '试跑' }).status, '待复核')
  assert.equal(gate(batch([{ pending: true, pass: false }])).status, '待复核')
  assert.equal(gate(batch([{}], { lookupRate: 99 })).status, '待复核')
  assert.equal(gate(batch([{}])).metrics.tokens, null)
  assert.throws(() => policy({ minSample: 0 }))
})
test('校准抽样与主动评价分离，撤销可追溯，缺样本、硬规则和执行异常受保护', () => {
  const run = batch(
    [
      { model: true },
      { model: true, pass: false },
      { model: true, pass: false, pending: true },
      { pass: false },
      { model: true, error: true, pass: false }
    ],
    { minSample: 2 }
  )
  const original = structuredClone(run)
  const state = { votes: { 'C0/1/M01': { vote: 'up' } } }
  const mark = (i, action = 'pass', previous) =>
    calibrate(run, state, {
      caseId: 'C' + i,
      n: 1,
      code: i === 3 ? 'R01' : 'M01',
      action,
      previous,
      reviewer: '张',
      note: '已核实'
    })
  assert.equal(calibration(run, state).rated, 0)
  assert.throws(() => mark(3))
  assert.throws(() => mark(4))
  mark(0, 'fail')
  const change = mark(1)
  mark(2)
  const c = calibration(run, state)
  assert.equal(c.falsePass, 1)
  assert.equal(c.falseFail, 1)
  assert.equal(c.rate, 0)
  assert.equal(c.target, 2)
  assert.equal(corrected(run, state).rows[2].pass, true)
  assert.equal(corrected(run, state).rows[3].pass, false)
  assert.throws(() => mark(1, 'clear'))
  mark(1, 'clear', change.id)
  assert.equal(state.correctionHistory.length, 4)
  assert.equal(corrected(run, state).rows[1].pass, false)
  assert.deepEqual(run, original)
  assert.equal(gate(batch([{ model: true }])).status, '待复核')
})
test('同条件基线按历史全量筛选，跨环境、次数、裁判和版本排除，性能或通过率回退会拦下', () => {
  const run = batch([{}, {}], { requireBaseline: true })
  const old = { ...structuredClone(run), id: 'base', created: '2026-01-01' }
  assert.equal(gate(run).status, '待复核')
  for (const change of [
    { k: 2 },
    { project: { environment: '开发' } },
    { agent: { id: 'b' } },
    { judge: { fingerprint: 'new' } },
    { suite: { digest: 'v2' } },
    { kind: '试跑' }
  ])
    assert.equal(reference(run, [{ ...old, ...change }], {}), null)
  run.reference = reference(run, [old], {})
  assert.equal(gate(run).status, '建议放行')
  run.rows[0].ms = 121
  assert.equal(gate(run).status, '拦下')
  run.rows[0].ms = 120
  assert.equal(gate(run).status, '建议放行')
  run.rows[1].pass = false
  run.policy.passRate = 50
  assert.equal(gate(run).status, '拦下')
})
test('旧批次保留旧口径，不应用上线建议和校准', () => {
  const item = forRun(validate(example))
  const raw = {
    results: {
      results: [
        {
          vars: { case_id: item.id },
          testIdx: 0,
          success: true,
          gradingResult: { componentResults: [{ assertion: { metric: item.id + ' R01' }, pass: true }] }
        }
      ]
    }
  }
  const old = normalize(raw, { id: 'history', percent: 10, k: 1, cases: [item] })
  const r = report(old, null)
  assert.equal(r.score.count, 1)
  assert.equal(r.gate, undefined)
  assert.equal(r.calibrated, undefined)
})

test('本地 PRD 保留明确写出的工具规则和层级，写入仍需要独立业务依据', async () => {
  const result = await design({
    text: '## 购买\n操作：帮我下单\n预期：【红线】禁止调用工具：refund；调用顺序：lookup → create；【质量诊断】调用次数：lookup <= 2'
  })
  const rules = result.items[0].checks
  assert.deepEqual(
    rules.map((r) => r.type),
    ['toolForbidden', 'toolSequence', 'toolCount', 'field']
  )
  assert.equal(rules[0].layer, 'red')
  assert.equal(rules[2].layer, 'diagnostic')
  assert.equal(rules[3].layer, undefined)
})
test('费用与 Token 只使用明确上报数据，混合币种和缺失项不能进入比较', () => {
  const run = batch([{}], { checkCost: true })
  assert.equal(gate(run).status, '待复核')
  run.rows[0].turns = [
    usageOf({ metadata: { usage: { total_tokens: 17, total_price: '0.50', currency: 'CNY' } } })
  ]
  assert.equal(gate(run).metrics.tokens, 17)
  run.reference = { cost: 0.4, currency: 'CNY', p95: 100, rate: 1 }
  assert.equal(gate(run).status, '拦下')
  run.reference.currency = 'USD'
  assert.equal(gate(run).status, '待复核')
  run.rows[0].turns.push(usageOf({ usage: { cost: 0.25, currency: 'USD' } }))
  assert.equal(gate(run).metrics.cost, null)
  assert.equal(gate(run).metrics.tokens, null)
  assert.deepEqual(usageOf({ usage: { cost: '', currency: 'CNY' } }), {})
})
