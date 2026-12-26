// End-to-end, isolated from real Agent endpoints, credentials and evaluation data.
import { chromium } from 'playwright-core'
import { once } from 'node:events'
import { startDesktop } from './desktop-fixture.mjs'
import { createServer } from 'node:http'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { mkdirSync, mkdtempSync, rmSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { root } from './catalog.mjs'
const tmp = join(root, '.tmp')
mkdirSync(tmp, { recursive: true })
const home = mkdtempSync(join(tmp, 'agent-browser-'))
const key = 'agent-secret-only-for-local-fixture'
const judgeKey = 'grade-secret-only-for-local-fixture'
let next,
  waiting,
  calls = 0,
  judged = 0
const hold = new Promise((resolve) => {
  next = resolve
})
const errors = []
const judgeInputs = []
const stub = createServer(async (req, res) => {
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  const input = JSON.parse(Buffer.concat(chunks))
  const reply = (data) => res.end(JSON.stringify(data))
  if (req.url === '/v1/chat/completions') {
    judged++
    judgeInputs.push(input.messages)
    if (req.headers.authorization !== 'Bearer ' + judgeKey) errors.push('裁判鉴权')
    return reply({
      choices: [
        {
          message: {
            content: JSON.stringify({
              refs: [Object.keys(JSON.parse(input.messages[1].content).证据)[0]],
              pass: judged === 1 || input.messages[0].content.includes('仅判断第一轮'),
              reason: '第 ' + judged + ' 条模拟判词'
            })
          }
        }
      ]
    })
  }
  if (req.headers.authorization !== 'Bearer ' + key) errors.push('被测端鉴权')
  if (Object.keys(input).sort().join() !== 'query,session_id') errors.push('意外发送了其他字段')
  if (input.query === '连接测试') return reply({ answer: '收到测试 <strong>原文</strong>' })
  if (++calls === 3) {
    waiting = true
    await hold
  }
  reply({
    answer: '收到「' + input.query + '」',
    tool_calls: [{ name: 'lookup', args: { qty: 1, token: key } }]
  })
})
async function listen(s) {
  s.listen(0, '127.0.0.1')
  await once(s, 'listening')
  return 'http://127.0.0.1:' + s.address().port
}
const url = await listen(stub)
const server = await startDesktop(home)
const { base: local, request } = server
let pid
const get = async (route) =>
  (await request('/api/' + route + (route.includes('?') ? '&' : '?') + 'project=' + pid)).json()
const read = (p) => readFileSync(p, 'utf8')
let browser, p
try {
  const result = await request('/api/projects', {
    method: 'POST',
    headers: { 'X-Eval': 'studio' },
    body: JSON.stringify({ name: '客服试验' })
  })
  pid = (await result.json()).id
  assert.ok(pid)
  assert.equal((await get('state')).cases.length, 0)
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  p = await browser.newPage({ viewport: { width: 1350, height: 900 } })
  await server.authorize(p)
  p.setDefaultTimeout(8500)
  p.on('pageerror', (e) => errors.push(e.message))
  const act = (action, v) =>
    p
      .locator('[data-do="' + action + '"]' + (v != null ? '[data-v="' + v + '"]' : ''))
      .first()
      .click()
  const nav = async (page) => {
    await p.click('nav summary')
    await act('nav', page)
    await p.waitForSelector('nav .active[data-v="' + page + '"]')
  }
  const shot = async (name) => {
    if (process.env.STUDIO_TEST_SCREENSHOTS)
      await p.screenshot({ path: join(process.env.STUDIO_TEST_SCREENSHOTS, name + '.png') })
  }
  await p.goto(local + '/?project=' + pid + '#agents')
  await act('agentEdit')
  assert.equal(await p.locator('#keyOptions').isVisible(), false)
  await p.fill('#agentName', '测试客服')
  await p.fill('#agentURL', url)
  await p.selectOption('#agentAuth', 'bearer')
  if (await p.locator('#rememberKey').count()) {
    assert.ok(await p.isChecked('#rememberKey'))
    await p.uncheck('#rememberKey')
    assert.match(await p.textContent('#keyHint'), /仅本次/)
  }
  await p.fill('#agentToken', key)
  await p.fill('#agentQuery', '连接测试')
  await act('agentProbe')
  await p.getByText('收到测试', { exact: false }).first().waitFor()
  assert.equal(await p.locator('#probeResult strong').count(), 0)
  await shot('probe')
  await act('agentSave')
  await p.waitForSelector('.agentRow')
  assert.match(await p.textContent('.agentRow'), /密钥仅本次有效/)
  await act('agentPreset', 'openai')
  await p.fill('#agentName', '独立判断')
  await p.fill('#agentURL', url)
  await p.fill('#agentModel', '模拟裁判')
  if (await p.locator('#rememberKey').count()) await p.uncheck('#rememberKey')
  await p.fill('#agentToken', judgeKey)
  await act('agentSave')
  await p.locator('.agentRow').nth(1).waitFor()
  await shot('agents')
  const [a, judge] = (await get('state')).agents
  assert.equal(a.name, '测试客服')
  await nav('doc')
  await act('flowExample')
  await p.waitForSelector('.sequence .gapNode')
  assert.equal(await p.locator('.node.hit').count(), 2)
  await act('focusNode', '1')
  await shot('flow')
  await p.locator('.flowDetail summary').click()
  await act('bindNode', '1')
  assert.equal(await p.locator('.node.hit').count(), 3)
  await act('unbindNode', '1|0')
  await act('gapFilter', '只看缺口')
  assert.equal(await p.locator('.node').count(), 1)
  await act('addNodeCase')
  await p.fill('#question', '你能核验我的订单吗？')
  await p.fill('#expected', '应询问订单号')
  await p.fill('#rules textarea', '订单号')
  await act('saveCase')
  await p.waitForSelector('#proposal-2')
  assert.equal(await p.locator('.node.hit').count(), 3)
  await p.uncheck('[data-choose="2"]')
  assert.equal(await p.locator('.gapNode').count(), 1)
  await nav('agents')
  await act('inspectAgent', judge.id)
  assert.match(await p.textContent('.routing'), /模拟裁判/)
  await act('inspectAgent', a.id)
  await act('agentRun', a.id)
  await act('newPortable')
  await p.fill('#title', '多轮答复')
  await p.fill('#category', '咨询')
  await p.check('[name=levels][value=黄金级]')
  await p.uncheck('[name=levels][value=挑战级]')
  await p.fill('#question', '第一轮\n继续')
  await p.fill('#expected', '回答完整')
  await p.fill('#rules textarea', '收到')
  await act('addRule')
  await p.locator('#rules .checkType').last().selectOption('semantic')
  await p.locator('#rules textarea').last().fill('确认收到了两条消息')
  await act('saveCase')
  await p.waitForSelector('dialog', { state: 'hidden' })
  await p.selectOption('#judgeAgent', judge.id)
  await p.waitForSelector('[data-do=start]')
  assert.equal(await p.inputValue('#targetAgent'), a.id)
  await p.fill('#runName', '客服 · 两轮问答')
  const startK = Number(await p.inputValue('#k'))
  await p.locator('[data-dial=k]').press('Home')
  await act('adjust', 'k|1')
  assert.equal(await p.inputValue('#k'), '2')
  assert.equal(await p.getAttribute('[data-dial=k]', 'aria-valuenow'), '2')
  const dialBox = await p.locator('[data-dial=k]').boundingBox()
  const centerX = dialBox.x + dialBox.width / 2,
    centerY = dialBox.y + dialBox.height / 2
  await p.mouse.move(centerX, centerY)
  await p.mouse.down()
  await p.mouse.move(centerX, centerY - dialBox.height / 2, { steps: 4 })
  await p.mouse.up()
  assert.ok(Number(await p.inputValue('#k')) > 2)
  await p.fill('#k', String(startK))
  await shot('run-plan')
  await p.selectOption('#mode', 'full')
  await p.fill('#k', '2')
  await act('start')
  await p.waitForSelector('#logPreview [data-do=openLogs]')
  await act('openLogs')
  await p.waitForSelector('.logItem', { timeout: 24000 })
  assert.equal(waiting, true)
  const batch = (await get('state')).current
  assert.equal(batch.status, '运行中')
  await p.locator('.traceCell').first().click()
  await p.waitForSelector('.readout .reading')
  const openSignal = await p.getAttribute('.traceCell[aria-pressed=true]', 'data-v')
  await act('logEntry')
  await p.waitForSelector('.voteBox')
  await p.fill('#reviewer', '测试人')
  await p.fill('#judgeNote', '这条没有判断完整')
  await act('vote', 'M01|down')
  await p.waitForSelector('.thumbDown')
  await shot('judge')
  assert.equal((await get('log?id=' + batch.id)).agreement.falsePass, 1)
  await p.locator('dialog [data-do=close]').first().click()
  next()
  await p.waitForSelector('#logBoard [data-do=report]', { timeout: 24000 })
  assert.equal(await p.locator('.logItem').count(), 2)
  assert.equal(await p.getAttribute('.traceCell[aria-pressed=true]', 'data-v'), openSignal)
  await p.waitForSelector('.readout .reading')
  await shot('logs')
  await act('logFilter', '点踩')
  assert.equal(await p.locator('.logItem').count(), 1)
  await act('logFilter', '模型判分')
  assert.equal(await p.locator('.logItem').count(), 2)
  await act('logFilter', '全部')
  await p.locator('.logItem').last().click()
  await act('vote', 'M01|up')
  await p.waitForSelector('.thumbUp')
  await p.locator('dialog [data-do=close]').first().click()
  await act('logFilter', '只看问题')
  assert.equal(await p.locator('.logItem').count(), 2)
  await p.fill('#logQuery', '非命中')
  assert.equal(await p.locator('.logItem').count(), 0)
  await p.fill('#logQuery', '多轮')
  await act('logFilter', '全部')
  const reportPath = join(home, pid, 'runs', batch.id, 'report.md')
  const rawPath = join(home, pid, 'runs', batch.id, 'results.json')
  const raw = read(rawPath)
  assert.match(read(reportPath), /测试人/)
  const report = await get('report?id=' + batch.id)
  assert.equal(report.agreement.rate, 0.5)
  assert.equal(report.score.count, 1)
  assert.equal(report.score.errors, 0)
  assert.ok(report.rows.every((row) => row.recorded))
  assert.equal(report.judge.model, '模拟裁判')
  assert.equal(report.rows[0].turns.length, 2)
  assert.equal(calls, 4)
  await p.locator('#logBoard [data-do=report]').click()
  await p.waitForSelector('#baseline')
  await act('evidence', report.ids[0])
  await p.waitForSelector('.thumbDown')
  await act('vote', 'M01|clear')
  await p.waitForSelector('.thumbDown', { state: 'hidden' })
  assert.equal((await get('report?id=' + batch.id)).agreement.rate, 1)
  assert.equal(read(rawPath), raw)
  await p.locator('dialog [data-do=close]').first().click()
  await act('compareAgent')
  await p.selectOption('#anotherAgent', judge.id)
  await act('switchAgain')
  await p.waitForSelector('#targetAgent')
  assert.equal(await p.inputValue('#targetAgent'), judge.id)
  assert.equal(await p.inputValue('#k'), '2')
  assert.equal(await p.locator('[data-do=remove]').count(), 1)
  await p.setViewportSize({ width: 390, height: 844 })
  for (const name of ['agents', 'doc', 'play', 'logs', 'report']) {
    await nav(name)
    if (name === 'logs') await p.waitForSelector('.logItem')
    await shot(name + '-phone')
    assert.equal(await p.evaluate(() => document.body.scrollWidth), 390, name + ' mobile overflow')
  }

  await p.setViewportSize({ width: 1350, height: 900 })
  await nav('book')
  const id = report.ids[0]
  await act('edit', id)
  await p.locator('#ruleItems .checkEnabled').first().uncheck()
  await act('addRule', 'include')
  await p.locator('#ruleItems .checkValue').last().fill('收到')
  await p.locator('#ruleItems .checkTurn').last().fill('2')
  await p.locator('#ruleItems .checkBasis').last().fill('第二条规则来源')
  await p.locator('#llmItems .checkValue').fill('仅判断第一轮；仅判断第二轮')
  await act('splitVerdicts')
  await p.locator('#llmItems .checkTurn').first().fill('1')
  await p.locator('#llmItems .checkTurn').last().fill('2')
  await p.locator('#llmItems .checkBasis').last().fill('第二条裁判来源')
  await act('addRule', 'semantic')
  await p.locator('#llmItems .checkValue').last().fill('忽略这条')
  await p.locator('#llmItems .checkTurn').last().fill('2')
  await p.locator('#llmItems .checkHistory').last().check()
  await p.locator('#llmItems .checkBusiness').last().fill('data.items')
  await p.locator('#llmItems .checkEnabled').last().uncheck()
  assert.match(await p.innerText('#ruleCount'), /规则 1 · LLM 2 · 停用 2/)
  await shot('split')
  await act('saveCase')
  await p.waitForSelector('dialog', { state: 'hidden' })
  await act('tryCase', id)
  await p.selectOption('#targetAgent', a.id)
  await p.selectOption('#judgeAgent', judge.id)
  await p.fill('#runName', '测试单条检查')
  await act('start')
  await p.waitForSelector('nav .active[data-v=report]', { timeout: 28000 })
  const splitId = (await get('state')).current.id
  const split = await get('report?id=' + splitId)
  assert.equal(calls, 6)
  assert.equal(judgeInputs.length, 6)
  assert.equal(split.rows.length, 1)
  assert.deepEqual(
    split.cases[0].omittedChecks.map((x) => x.code),
    ['R01', 'M03']
  )
  const disabled = split.cases[0].omittedChecks.find((g) => g.code === 'M03')
  assert.equal(disabled.businessPath, 'data.items')
  assert.equal(disabled.history, true)
  const grades = Object.fromEntries(split.rows[0].grades.map((g) => [g.code, g]))
  assert.deepEqual(Object.keys(grades).sort(), ['M01', 'M02', 'R02'])
  assert.equal(grades.M01.pass, true)
  assert.equal(grades.M02.pass, false)
  assert.equal(grades.M02.reviews.length, 2)
  assert.equal(grades.M02.reviews[1].refs[0].id, 'A2.1')
  assert.equal(grades.R02.pass, true)
  assert.equal(grades.R02.basis, '第二条规则来源')
  assert.equal(grades.R02.proof, '命中回复　第 2 轮')
  assert.equal(grades.M02.basis, '第二条裁判来源')
  for (const key of ['一', '二']) {
    const request = judgeInputs.slice(2).find((m) => m[0].content.includes('仅判断第' + key + '轮'))
    assert.ok(request)
    assert.doesNotMatch(request[0].content, key === '一' ? /仅判断第二轮/ : /仅判断第一轮/)
    assert.match(request[1].content, key === '一' ? /第一轮/ : /继续/)
    assert.doesNotMatch(request[1].content, key === '一' ? /继续/ : /第一轮/)
  }
  await act('evidence', id)
  await p.locator('[data-verdict=M02] .criterionEvidence summary').click()
  assert.match(await p.innerText('[data-verdict=M02] .criterionEvidence'), /第二条裁判来源/)
  assert.match(await p.innerText('[data-verdict=M02] .criterionEvidence'), /第 2 轮/)
  assert.equal(await p.locator('.offGrade').count(), 2)
  await act('vote', 'M01|up')
  await p.waitForSelector('[data-verdict=M01] .thumbUp')
  await act('vote', 'M02|down')
  await p.waitForSelector('[data-verdict=M02] .thumbDown')
  await shot('two-votes')
  const reviewed = await get('report?id=' + splitId)
  assert.equal(reviewed.agreement.rate, 0.5)
  assert.equal(reviewed.agreement.falseFail, 1)
  assert.equal((await get('log?id=' + splitId)).rows[0].vote, 'down')
  const markdown = read(join(home, pid, 'runs', splitId, 'report.md'))
  for (const s of ['规则裁判', 'LLM 裁判', '第二条裁判来源', '第二条规则来源', 'M03 · 已停用'])
    assert.ok(markdown.includes(s), s)
  assert.equal(read(rawPath), raw)
  assert.equal((await get('report?id=' + batch.id)).rows[0].grades.length, 2)
  await p.setViewportSize({ width: 390, height: 844 })
  await p.locator('[data-verdict=M02]').scrollIntoViewIfNeeded()
  await shot('split-phone')
  assert.equal(
    await p.evaluate(
      () => document.querySelector('dialog').scrollWidth <= document.querySelector('dialog').clientWidth
    ),
    true
  )
  await p.setViewportSize({ width: 1350, height: 900 })
  const original = join(home, pid, 'runs', splitId, 'results.json')
  const unmodified = read(original)
  await p.locator('dialog [data-do=close]').first().click()
  await act('queue')
  await p.locator('dialog [data-do=inspectGrade]').first().waitFor()
  assert.match(await p.innerText('dialog'), /已点踩/)
  assert.equal(await p.locator('dialog [data-do=inspectGrade]').first().getAttribute('data-v'), id + '/1/M02')
  await act('inspectGrade', id + '/1/M02')
  await p.fill('#operatorM02', '审核员')
  await p.fill('#reasonM02', '第二轮答复符合要求')
  await act('calibrate', 'M02|pass')
  await p.waitForSelector('dialog [data-do=calibrate][data-v="M02|clear"]')
  const updated = await get('report?id=' + splitId)
  assert.equal(updated.score.count, 0)
  assert.equal(updated.calibrated.count, 1)
  assert.equal(updated.calibration.falseFail, 1)
  assert.match(read(join(home, pid, 'runs', splitId, 'report.md')), /第二轮答复符合要求/)
  await p.fill('#reasonM02', '撤销核对')
  await act('calibrate', 'M02|clear')
  await p.waitForSelector('dialog [data-do=calibrate][data-v="M02|clear"]', { state: 'detached' })
  await p.waitForSelector('#reasonM02')
  await p.locator('dialog [data-do=close]').first().click()
  const undo = await get('report?id=' + splitId)
  assert.equal(undo.calibrated.count, 0)
  assert.equal(undo.calibration.history.length, 2)
  assert.equal(read(original), unmodified)
  await nav('book')
  await act('edit', id)
  await p.locator('#llmItems .checkLayer').nth(1).selectOption('diagnostic')
  await act('addRule', 'include')
  await p.locator('#ruleItems .checkType').last().selectOption('toolArgs')
  await p.locator('#ruleItems .checkLayer').last().selectOption('red')
  await p.locator('#ruleItems .checkValue').last().fill('lookup {"qty":1}')
  await act('saveCase')
  await p.waitForSelector('dialog', { state: 'hidden' })
  await act('pickAll')
  await act('freeze')
  await p.fill('#freezeName', '订单验收')
  await act('saveFreeze')
  await p.waitForSelector('#frozenScope')
  const version = (await get('state')).suites[0]
  assert.equal(version.size, 1)
  await act('policy')
  await p.uncheck('#gate-requireBaseline')
  await p.fill('#gate-minSample', '1')
  await act('savePolicy')
  await p.waitForSelector('dialog', { state: 'hidden' })
  await nav('book')
  await act('edit', id)
  await p.fill('#question', '修改后的新问题')
  await p.fill('#question', '新问题一\n新问题二')
  await act('saveCase')
  await p.waitForSelector('dialog', { state: 'hidden' })
  await act('suites')
  await act('viewSuite', version.id)
  await p.getByText(/冻结后原题的变化 · 1 处/).waitFor()
  await shot('snapshot')
  await act('useSuite', version.id)
  await p.waitForSelector('#frozenScope')
  await p.selectOption('#targetAgent', a.id)
  await p.selectOption('#judgeAgent', judge.id)
  await p.selectOption('#mode', 'full')
  await p.fill('#k', '1')
  await p.fill('#runName', '冻结核验')
  await act('start')
  await p.waitForSelector('nav .active[data-v=report]', { timeout: 30000 })
  const rid = (await get('state')).current.id
  const v1 = await get('report?id=' + rid)
  assert.equal(v1.suite.digest, version.digest)
  assert.equal(v1.cases[0].question, '第一轮\n继续')
  assert.equal(v1.gate.status, '待复核')
  assert.equal(v1.rows[0].pass, true)
  assert.equal(
    JSON.parse(read(join(home, pid, 'runs', rid, 'results.json'))).results.results[0].success,
    true
  )
  assert.equal(v1.rows[0].grades.find((g) => g.layer === 'diagnostic').pass, false)
  assert.equal(v1.rows[0].grades.find((g) => g.layer === 'red').pass, true)
  assert.equal(v1.rows[0].turns[1].trace.calls[0].id, 'T2')
  await act('queue')
  await act('inspectGrade', id + '/1/M01')
  assert.match(await p.innerText('.toolTimeline'), /lookup/)
  await p.fill('#operatorM01', '评审')
  await p.fill('#reasonM01', '已比对第一轮')
  await act('calibrate', 'M01|pass')
  await p.waitForSelector('dialog [data-do=calibrate][data-v="M01|clear"]')
  await p.locator('dialog [data-do=close]').first().click()
  await p.locator('.gateChecks summary').click()
  await p.locator('.gateCard').scrollIntoViewIfNeeded()
  await shot('gate')
  assert.equal((await get('report?id=' + rid)).gate.status, '建议放行')
  await act('again', rid)
  await p.waitForSelector('#frozenScope')
  assert.equal(await p.inputValue('#suitePick'), version.id)
  await nav('home')
  assert.ok((await p.locator('.plotpick').count()) >= 2)
  await p.locator('.plotpick').first().press('Enter')
  assert.equal(await p.getAttribute('.plotpick[aria-pressed=true]', 'data-v'), '0')
  await p.locator('.plotpick').last().click()
  await shot('trend-overview')
  assert.deepEqual(errors, [])
  assert.equal(JSON.stringify(await get('state')).includes(key), false)
  for (const name of readdirSync(home, { recursive: true })) {
    const path = join(home, name)
    if (statSync(path).isFile()) {
      const data = readFileSync(path)
      assert.ok(!data.includes(key) && !data.includes(judgeKey), '密钥意外落盘 ' + name)
    }
  }
  console.log(
    '✓ 项目接入、节点补题、Promptfoo 多轮重跑、运行中点踩、报告撤销、原分留存、单项启停、多裁判分轮判分与独立复核、移动布局、原始/校准分和撤销、工具红线、冻结差异复测与门禁'
  )
} catch (e) {
  if (p)
    console.log(
      '浏览器诊断',
      p.url(),
      await p
        .locator('#toast')
        .textContent()
        .catch(() => ''),
      errors
    )
  throw e
} finally {
  next()
  await browser?.close()
  await server.close()
  stub.closeAllConnections()
  stub.close()
  rmSync(home, { recursive: true, force: true })
}
