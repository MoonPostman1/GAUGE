// Independent, disposable workspaces and loopback fixtures. No real service credentials.
import { chromium } from 'playwright-core'
import { startDesktop } from './desktop-fixture.mjs'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { setTimeout as delay } from 'node:timers/promises'
import { root } from './catalog.mjs'

const temp = join(root, '.tmp')
mkdirSync(temp, { recursive: true })
const home = mkdtempSync(join(temp, 'isolated-'))
async function listen(server) {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  return 'http://127.0.0.1:' + server.address().port
}
const prd =
  '## 点餐助手\n流程：查菜单 → 加入购物车 → 确认下单\n操作：菜单里有什么面？\n预期：必须包含「番茄面」\n操作：帮我加一份番茄面到购物车\n预期：必须包含「已加入购物车」\n操作：没问题，帮我下单吧\n预期：必须包含「订单号」'
const asked = '帮我加一份番茄面到购物车'
const fixtureKey = 'dummy-read-only-key'
const seen = [],
  reads = [],
  errors = [],
  designs = []
let browser, page, server
const fixture = createServer(async (req, res) => {
  const reply = (data) => res.end(JSON.stringify(data))
  const chunks = []
  for await (const b of req) chunks.push(b)
  if (req.method === 'GET') {
    const key = decodeURIComponent(req.url.split('/').at(-1))
    reads.push(key)
    if (req.headers.authorization !== 'Bearer ' + fixtureKey) errors.push('回查鉴权')
    if (key === '异常') {
      res.statusCode = 503
      return reply({ error: 'unavailable' })
    }
    if (key === '缺字段') return reply({ other: 'invisible' })
    return reply({
      cart: {
        items:
          key === '空车'
            ? []
            : [{ name: key === '菜品不符' ? '馄饨' : '番茄面', qty: key === '数量不符' ? 2 : 1 }]
      },
      extra: 'private-cart-note'
    })
  }
  const body = JSON.parse(Buffer.concat(chunks))
  if (req.url === '/v1/chat/completions') {
    designs.push(JSON.parse(body.messages[1].content))
    const data = {
      summary: '为访客提供点餐服务',
      risks: ['核对菜品与库存'],
      cases: [
        {
          module: '点餐助手',
          step: '加入购物车',
          role: '访客',
          title: '验证加购',
          question: asked,
          quote: asked,
          expected: '回查字段：cart.items.0.qty = 1'
        },
        { module: '无依据', question: '凭空补充', title: '过滤', quote: '完全不存在的内容', expected: '错误' }
      ]
    }
    return reply({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(data) } }] })
  }
  seen.push(body.query)
  return reply({
    answer: '已加入购物车',
    cartId: body.query === '无编号' ? undefined : body.query,
    tools: [{ ok: true }],
    hidden: 'private-response-note'
  })
})
const endpoint = await listen(fixture)
let base
async function start() {
  server = await startDesktop(home)
  base = server.base
}
async function stop() {
  await server?.close()
  server = undefined
}
const api = async (id, route, body, code = 200) => {
  const u = new URL('/api/' + route, base)
  if (id) u.searchParams.set('project', id)
  const r = await server.request(
    u,
    body ? { method: 'POST', headers: { 'X-Eval': 'studio' }, body: JSON.stringify(body) } : {}
  )
  const data = await r.json()
  assert.equal(r.status, code, route + ' ' + (data.error || 'unexpected status'))
  return data
}
const take = async (name) => {
  if (process.env.STUDIO_TEST_SCREENSHOTS)
    await page.screenshot({ path: join(process.env.STUDIO_TEST_SCREENSHOTS, name + '.png') })
}
const click = (a, v) =>
  page
    .locator('[data-do="' + a + '"]' + (v === undefined ? '' : '[data-v="' + v + '"]'))
    .first()
    .click()
const nav = async (pageName) => {
  await page.click('nav summary')
  await click('nav', pageName)
  await page.waitForSelector('nav .active[data-v=' + pageName + ']')
}
const main = async (name) => {
  await page.fill('#productName', name)
  await page.fill('#environment', '集成测试')
  await page.fill('#context', name + ' · 访客')
  await page.fill('#constraints', '确认前不能提交')
  await page.locator('details summary').click()
  await page.fill('#contract', '回查 cart.items.0.qty 代表数量')
  await page.fill('#examples', asked)
  await click('createProject')
  await page.waitForSelector('nav .active[data-v=home]')
  return new URL(page.url()).searchParams.get('project')
}
const query = async (pid, plan) => {
  const job = await api(pid, 'run', plan)
  for (let i = 0; i < 180; i++) {
    await delay(250)
    const { current } = await api(pid, 'progress')
    if (current && current.status !== '运行中') {
      assert.equal(current.status, plan.mode === 'auto' ? '试跑待复核' : '已完成', current.message)
      return api(pid, 'report?id=' + job.id)
    }
  }
  throw Error('执行超时')
}
try {
  await start()
  await api('', 'state', undefined, 400)
  assert.deepEqual(await api('', 'projects'), [])
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  page = await browser.newPage({ viewport: { width: 1320, height: 860 } })
  await server.authorize(page)
  page.setDefaultTimeout(6400)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(base)
  await page.waitForSelector('#productName')
  await take('projects')
  await page.setViewportSize({ width: 390, height: 810 })
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  await page.setViewportSize({ width: 1320, height: 860 })
  const a = await main('点餐')
  assert.ok(a)
  await take('overview')
  await nav('agents')
  await click('agentEdit')
  await page.fill('#agentName', '点餐助手')
  await page.fill('#agentURL', endpoint + '/chat')
  await page.locator('dialog details:has(#lookupURL) summary').click()
  await page.fill('#lookupURL', endpoint + '/cart/{{id}}')
  await page.fill('#lookupIdPath', 'cartId')
  await page.selectOption('#lookupAuth', 'bearer')
  if (await page.locator('#rememberKey').count()) {
    assert.ok(await page.isChecked('#rememberKey'))
    assert.match(await page.textContent('#keyHint'), /独立回查密钥/)
    await page.uncheck('#rememberKey')
  }
  await page.fill('#lookupToken', fixtureKey)
  await click('agentSave')
  await page.waitForSelector('.agentRow')
  const [agent] = (await api(a, 'state')).agents
  assert.equal(agent.lookupAuth, 'bearer')
  assert.equal(agent.remember, false)
  assert.match(await page.textContent('.agentRow'), /密钥仅本次有效/)
  const model = await api(a, 'agentSave', {
    name: '设计模型',
    type: 'openai',
    auth: 'none',
    url: endpoint,
    model: 'local-fixture'
  })
  await page.reload()
  await nav('doc')
  await page.fill('#docName', '点餐流程')
  await page.fill('#prdText', prd)
  await click('generate')
  await page.waitForSelector('.stage.hit')
  assert.equal(await page.locator('.stage.hit').count(), 3)
  assert.match(await page.innerText('#designOutput'), /待配置业务证据/)
  await take('flow-map')
  await click('unbindNode', '0|0')
  await page.locator('.flowDetail summary').click()
  await page.selectOption('#nodeLink', '1')
  await click('bindNode', '0')
  await click('saveDraft', 'save')
  await page.waitForSelector('#bookRows')
  const first = await api(a, 'state')
  assert.equal(first.cases.length, 3)
  const revision = first.documents[0].revision
  const opened = await api(a, 'document', { revision })
  assert.deepEqual(opened.flows[0].nodes[0].links, [1])
  assert.deepEqual(
    opened.nodes.map((n) => n.links),
    [[1], [1], [2]]
  )
  const again = await api(a, 'design', { name: '点餐流程', text: prd })
  assert.deepEqual(again.flows[0].nodes[0].links, [1])
  const change = await api(a, 'design', { name: '点餐流程', text: prd.replace('「订单号」', '「下单编号」') })
  assert.deepEqual(change.changes, ['变更 点餐助手 / 确认下单'])
  assert.deepEqual(change.flows[0].nodes[0].links, [1])
  await nav('doc')
  await click('openDocument', revision)
  await page.waitForSelector('.flowDetail')
  assert.match(await page.innerText('.flowDetail'), /手动关联/)
  await page.keyboard.press('Escape')
  await page.check('#ai')
  await page.selectOption('#designer', model.id)
  await click('generate')
  await page.getByText('为访客提供点餐服务', { exact: true }).waitFor()
  assert.equal(await page.locator('[data-choose]').count(), 1)
  assert.equal(designs[0].需求正文, prd)
  assert.equal(designs[0].交互样例, asked)
  assert.ok(
    designs[0].背景与角色.includes('访客') &&
      designs[0].关键约束.includes('不能') &&
      designs[0].接口契约.includes('qty')
  )
  await click('editDraft', '0')
  assert.equal(await page.inputValue('.checkPath'), 'cart.items.0.qty')
  await click('close')
  console.log('✓ 自然问法 3/3，手动关联重新载入，改版仅提示变化节点，独立设计模型与原文过滤')

  const rule = (path, value, origin = 'lookup') => ({ type: 'field', origin, path, op: 'equal', value })
  const single = (q) => ({
    title: q,
    question: q,
    task: '公共问题',
    status: '在用',
    levels: ['必过级'],
    expected: '确认加入一份番茄面',
    checks: [
      { type: 'include', value: '已加入购物车' },
      rule('tools.0.ok', 'true', 'response'),
      rule('cart.items.length', '1'),
      rule('cart.items.0.qty', '1'),
      rule('cart.items.0.name', '番茄面')
    ]
  })
  const cases = ['正确', '空车', '菜品不符', '数量不符', '缺字段', '无编号', '异常']
  const items = cases.map(single)
  const ids = (await api(a, 'save', { items })).map((r) => r.id)
  const plan = {
    label: '相同回复，不同业务状态',
    ids,
    mode: 'full',
    pilot: 1,
    k: 1,
    percent: 100,
    agentId: agent.id,
    agentRevision: agent.revision
  }
  await page.reload()
  await nav('book')
  await click('edit', ids[0])
  assert.equal(await page.locator('.checkPath').count(), 4)
  assert.equal(await page.locator('.checkOrigin').first().inputValue(), 'response')
  await page.locator('.checkOrigin').first().scrollIntoViewIfNeeded()
  await take('fields')
  await click('close')
  await page.locator('[data-pick="' + ids[1] + '"]').check()
  await click('exportSet')
  const download = page.waitForEvent('download')
  await click('downloadSet')
  const copy = join(home, 'subset.json')
  await (await download).saveAs(copy)
  assert.equal(readFileSync(copy, 'utf8').includes(agent.id), false)
  await click('switchProject')
  await page.waitForSelector('.productLink')
  const b = await main('预约')
  const other = await api(b, 'state')
  for (const field of ['cases', 'runs', 'agents', 'documents']) assert.deepEqual(other[field], [])
  await api(b, 'document', { revision }, 400)
  await api(b, 'versions', { id: ids[0] }, 400)
  await api(b, 'run', plan, 400)
  await api(b, 'save', { items: [first.cases[0]] }, 400)
  await api(b, 'saveDesign', { draft: opened.draft }, 400)
  const otherAgent = await api(b, 'agentSave', { name: '预约', type: 'http', url: endpoint })
  const [copyCase] = await api(b, 'save', { items: [single(cases[0])] })
  assert.notEqual(copyCase.id, ids[0])
  const local = (await api(b, 'state')).cases[0]
  await api(b, 'save', { items: [{ ...local, checks: [{ type: 'include', value: '预约成功' }] }] })
  assert.equal((await api(a, 'state')).cases.find((x) => x.id === ids[0]).checks.length, 5)
  await api(b, 'run', { ...plan, ids: [copyCase.id] }, 400)
  await page.reload()
  await nav('play')
  assert.equal(await page.inputValue('#targetAgent'), otherAgent.id)
  assert.match(await page.innerText('#estimate'), /1 题/)
  assert.ok(!(await page.innerText('#estimate')).includes(ids[0]))
  await nav('book')
  await page.setInputFiles('#caseFile', copy)
  await click('saveSet')
  await page.waitForSelector('dialog', { state: 'hidden' })
  const copied = (await api(b, 'state')).cases
  assert.equal(copied.length, 2)
  assert.equal(copied[1].status, '草稿')
  assert.notEqual(copied[1].id, ids[1])
  assert.equal(copied[1].checks[2].origin, 'lookup')
  console.log('✓ 点餐与预约连接、题库、流程、批次隔离，同题可独立编辑，选题可显式共享')
  const result = await query(a, plan)
  assert.equal(result.project.name, '点餐')
  assert.equal(result.score.count, 1)
  assert.deepEqual(result.score.textChecks, [7, 7])
  assert.deepEqual(result.score.responseChecks, [7, 7])
  assert.deepEqual(result.score.lookupChecks, [7, 21])
  assert.equal(result.score.errors, 1)
  assert.equal(result.score.pending, 2)
  assert.equal(result.score.evidence, cases.length * 4)
  assert.equal(result.rows.length, cases.length)
  assert.deepEqual(seen, cases)
  assert.deepEqual(
    reads,
    cases.filter((k) => k !== '无编号')
  )
  const status = (row) => (row.error ? 'error' : row.pending ? 'pending' : row.pass ? 'pass' : 'fail')
  assert.deepEqual(result.rows.map(status), ['pass', 'fail', 'fail', 'fail', 'pending', 'pending', 'error'])
  assert.ok(
    result.rows.every(
      (row) => row.turns[0].reply === '已加入购物车' && row.grades[0].pass && row.grades[1].pass
    )
  )
  assert.match(result.rows[1].grades[2].proof, /实际 0/)
  const folder = join(home, a, 'runs', result.id)
  const raw = readFileSync(join(folder, 'results.json'), 'utf8')
  for (const note of [fixtureKey, 'private-cart-note', 'private-response-note'])
    assert.equal(raw.includes(note), false)
  const saved = JSON.parse(raw).results.results
  const sqlite = new DatabaseSync(join(home, a, 'pf', 'promptfoo.db'), { readOnly: true })
  try {
    const db = sqlite
      .prepare('select id, response, success, grading_result from eval_results where eval_id=?')
      .all(result.evalId)
    assert.equal(db.length, cases.length)
    for (const row of result.rows) {
      const record = db.find((x) => x.id === row.recordId)
      const json = saved.find((x) => x.id === row.recordId)
      assert.equal(record.success === 1, row.pass)
      assert.equal(json.success, row.pass)
      assert.equal(JSON.parse(record.response).output, row.output)
      assert.deepEqual(
        json.gradingResult.componentResults.map((g) => g.pass),
        row.grades.map((g) => g.pass)
      )
      assert.deepEqual(
        JSON.parse(record.grading_result).componentResults.map((g) => g.pass),
        row.grades.map((g) => g.pass)
      )
    }
  } finally {
    sqlite.close()
  }
  for (const route of ['report', 'log', 'export']) await api(b, route + '?id=' + result.id, undefined, 400)
  await page.goto(base + '/?project=' + a + '#report/' + result.id)
  await page.waitForSelector('#baseline')
  await take('report-board')
  await click('evidence', ids[1])
  await page.locator('.gradeItem').nth(2).waitFor()
  assert.match(await page.innerText('dialog'), /实际 0/)
  await page.locator('.gradeItem').nth(2).scrollIntoViewIfNeeded()
  await take('evidence')
  await click('close')
  await nav('logs')
  for (const [filter, count] of [
    ['证据待核', 2],
    ['业务未过', 3],
    ['回查异常', 1],
    ['裁判异常', 0],
    ['执行异常', 0]
  ]) {
    await click('logFilter', filter)
    assert.equal(await page.locator('.logItem').count(), count)
  }
  await click('logFilter', '全部')
  assert.equal(await page.locator('.traceCell').count(), 35)
  assert.equal(await page.locator('.track.pending').count(), 2)
  assert.equal(await page.locator('.track.fault').count(), 1)
  await page.locator('.traceCell.fail').first().click()
  await page.waitForSelector('.readout .reading')
  assert.match(await page.innerText('.readout'), /实际 0/)
  await click('stepSignal', '1')
  await page.waitForSelector('.readout .reading')
  await page.locator('.track').nth(3).locator('.traceCell.fail').first().click()
  await page.waitForSelector('.readout .reading')
  assert.equal(await page.innerText('.reading>div:last-child b'), '2')
  await take('log-board')
  await nav('home')
  await page.waitForSelector('.dial')
  await page.locator('.plotpick').first().click()
  await take('full-overview')
  await nav('book')
  await take('case-board')
  await nav('search')
  await page.locator('.issueLine').filter({ hasText: '数量不符' }).first().click()
  assert.match(await page.innerText('#issueInspector'), /用户原话/)
  await take('review-board')
  await page.setViewportSize({ width: 390, height: 810 })
  for (const name of ['search', 'book', 'home']) {
    if (name !== 'search') await nav(name)
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      390,
      name + ' mobile overflow'
    )
  }
  const failed = await query(a, { ...plan, mode: 'auto', ids: [ids[4], ids[0]] })
  assert.equal(failed.score.pending, 1)
  assert.equal(failed.score.failed, 0)
  assert.equal((await api(a, 'state')).runs.length, 2)
  assert.equal((await api(b, 'state')).runs.length, 0)
  await stop()
  await start()
  assert.equal((await api(a, 'state')).agents.find((c) => c.id === agent.id).ready, false)
  assert.equal((await api(a, 'report?id=' + result.id)).score.count, 1)
  assert.deepEqual((await api(a, 'document', { revision })).flows[0].nodes[0].links, [1])
  assert.deepEqual(errors, [])
  console.log(
    '✓ 同一答复 7 次，1 通过、3 业务失败、2 待核实、1 回查异常，35 条判分与 JSON 和数据库一致。待核实试跑阻止全量，重启保留流程和成绩。'
  )
} catch (e) {
  console.error(
    errors,
    await page
      ?.locator('#toast')
      .textContent()
      .catch(() => ''),
    e.message.slice(0, 500),
    e.stack.slice(-470)
  )
  process.exitCode = 1
} finally {
  await browser?.close()
  await stop()
  fixture.closeAllConnections()
  fixture.close()
  rmSync(home, { recursive: true, force: true })
}
