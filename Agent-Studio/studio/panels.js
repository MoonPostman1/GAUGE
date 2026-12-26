import { linkedDetail, linkedChecks } from './flow-view.js'
import {
  esc,
  icon,
  btn,
  link,
  pill,
  tag,
  time,
  pct,
  head,
  tabs,
  field,
  input,
  area,
  select,
  distinct
} from './widgets.js'
import { protocols, agentTitle, template, defaultPath } from './protocols.mjs'

import { rowVerdict } from './criteria.mjs'
import { operators } from './evidence.mjs'
import { wiring, pulse, shapeName } from './instruments.js'
export function keyStatus(a) {
  if (a.keyProblem === 'locked') return '钥匙串未解锁或未授权'
  if (a.keyProblem === 'unavailable') return '钥匙串不可用'
  if (a.keyProblem === 'mismatch') return '连接已变化，请重填密钥'
  if (!a.ready) return '待填密钥'
  if (a.auth === 'none' && a.lookupAuth !== 'bearer') return '无需鉴权'
  return a.remember ? '已存入钥匙串' : '密钥仅本次有效'
}
function agentBoard(agents, selected) {
  const a = agents.find((item) => item.id === selected) || agents[0]
  if (!a) return '<div class="scope empty">这里还没有连接。选择接入方式，配置第一个 Agent。</div>'
  const badge = (item) =>
    pill(
      keyStatus(item),
      !item.ready ? 'gold' : item.remember || keyStatus(item) === '无需鉴权' ? 'good' : 'cold'
    )
  const slot = (name, value) =>
    `<div class="between"><span class="dim">${name}</span><b>${esc(value)}</b></div>`
  const auth = { bearer: 'Bearer Token', apiKey: 'X-API-Key', none: '无需鉴权' }
  return `<div class="scope switchboard">
    <div class="bank">${agents
      .map(
        (
          item,
          i
        ) => `<button class="agentRow" data-do="inspectAgent" data-v="${esc(item.id)}" aria-pressed="${a.id === item.id}">
      <span class="mono">${String(i + 1).padStart(2, '0')}</span>
      <span class="detail"><strong>${esc(item.name)}</strong>　<span class="dim">v${esc(item.revision)}</span>
      <small>${esc(protocols[item.type])}</small>${badge(item)}</span><i class="jack"></i></button>`
      )
      .join('')}</div>
    <div class="routing"><div class="between"><div><h2>${esc(a.name)} ${pill('v' + a.revision)}</h2><small>${esc(new URL(a.url).host)}</small></div>${badge(a)}</div>
     ${wiring(a)}
     <div class="pair ports">${slot('协议', protocols[a.type])}${a.model ? slot('模型', a.model) : slot('回答字段', a.text ? '纯文本' : a.path || defaultPath(a.type))}
     ${slot('鉴权', auth[a.auth] || '—')}${slot('业务证据', a.lookupURL ? '已配置回查' : '未配置回查')}</div>
     <div class="between"><button class="link danger" data-do="agentDelete" data-v="${esc(a.id)}">移除</button>
      <div class="actions">${a.keyProblem === 'locked' ? link('重新读取', 'agentRetry', a.id) : ''}
      ${btn('编辑与测试', 'agentEdit', a.id, '', 'gear')}${btn('去评测', 'agentRun', a.id, 'primary', 'right')}</div>
     </div></div></div>`
}
export function agentList(db, selected) {
  return (
    head(
      '本机连接',
      db.agents.length + ' 个连接  /  ' + db.project.environment,
      link('新建项目用例', 'newPortable', '', 'add') + btn('接入 Agent', 'agentEdit', '', 'primary', 'add')
    ) +
    `<div class="stack">${agentBoard(db.agents, selected)}
  <section class="card connectGuide">
    <div><b>01</b><h3>选择接口</h3><p>准备测试地址、模型或 Dify 应用，以及测试专用密钥。</p></div>
    <div><b>02</b><h3>发一条测试消息</h3><p>检查返回的原话和耗时。测试消息单独发送，不计入成绩。</p></div>
    <div><b>03</b><h3>选择用例试跑</h3><p>先用一两题核对结果，再跑同一题集。报告中可手选另一批对照。</p></div>
  </section>
  <section class="inset"><h3>同事如何使用</h3><p>每人在自己的电脑上配置连接。${db.keychainAvailable ? '保存到本机钥匙串的密钥会在下次打开项目时自动读取。' : '本机钥匙串不可用，密钥只在本次服务运行期间有效。'}请使用隔离的测试环境，外部 Agent 可能调用真实工具。</p>
  <div class="row tight">${['http', 'openai', 'dify', 'workflow'].map((key) => btn('接入 ' + protocols[key], 'agentPreset', key, 'small')).join('')}</div></section></div>`
  )
}
export function agentForm(a, keychainAvailable) {
  const type = a.type || 'http',
    http = type === 'http',
    ai = type === 'openai',
    wf = type === 'workflow'
  const auth = a.auth || (http ? 'none' : 'bearer')
  return `<section class="stack">
    <div class="pair">${field('连接名称', input('agentName', a.name, '如 售后助手 · 测试环境'))}${field('接口类型', select('agentType', Object.entries(protocols), type))}</div>
    ${field(http ? 'POST 请求地址' : 'API 基础地址或完整接口地址', input('agentURL', a.url, http ? 'https://example.com/chat' : ai ? 'https://example.com/v1' : 'https://api.dify.ai/v1', 'url', 'autocomplete="off"'))}
    <small id="addressPreview"></small>
    ${ai ? field('模型 ID', input('agentModel', a.model, '填写服务端实际模型名称')) : ''}
    <div class="pair">${field('鉴权方式', select('agentAuth', [['bearer', 'Bearer Token'], ...(http ? [['apiKey', 'X-API-Key']] : []), ...(ai || http ? [['none', '无需密钥']] : [])], auth))}
    <div id="tokenField" ${auth === 'none' ? 'hidden' : ''}>${field('API 密钥', input('agentToken', '', '请输入 API Key', 'password', 'autocomplete="new-password"'))}</div></div>
    <div id="keyOptions" hidden>
      ${keychainAvailable ? `<div id="rememberChoice"><label class="choice"><input type="checkbox" id="rememberKey" ${a.remember !== false ? 'checked' : ''}>将密钥保存在本机钥匙串</label></div>` : ''}
      <small id="keyHint" role="status"></small>
    </div>
    ${
      http
        ? `${field('JSON 请求体', area('agentBody', a.body ? JSON.stringify(a.body, null, 2) : template, 5))}
    <small>用 {{query}} 表示本轮问题，{{session}} 是每次执行独立的会话号。历史消息可写成 "messages": "{{messages}}"，发送时会转换成数组。</small>
    <div class="pair">${field('回答字段 · 点号分隔', input('agentPath', a.path ?? defaultPath(type), '如 data.choices.0.text'))}
    ${field('返回的会话 ID 字段 · 可选', input('agentSession', a.sessionPath, '如 data.conversation_id'))}</div>
    <label class="choice"><input type="checkbox" id="plainText" ${a.text ? 'checked' : ''}>接口直接返回纯文本</label>
    <small>若由服务器分配会话 ID，填写返回字段并在请求体中使用 {{conversation_id}}。首轮为空。</small>`
        : ai
          ? '<div class="inset">调用 Chat Completions 接口。发送本题的多轮消息，从 choices.0.message.content 读取文本。</div>'
          : `${wf ? `<div class="pair">${field('开始节点输入变量', input('agentVar', a.variable || 'query'))}${field('回答字段', input('agentPath', a.path || defaultPath(type)))}</div><small>工作流逐次独立运行，仅使用单轮题。</small>` : '<div class="inset">使用对话接口接收流式回答。同一道题的追问沿用 conversation_id，每次重跑创建新会话。</div>'}
    ${field('其他输入变量 · JSON 对象', area('agentInputs', JSON.stringify(a.inputs || {}, null, 2), 2))}`
    }
  </section>
  <details class="collect" ${a.tracePath ? 'open' : ''}><summary>工具调用轨迹 · 可选</summary>
    <div class="stack tight">${field('工具数组路径', input('tracePath', a.tracePath, '如 data.trace.calls'))}
    <small>启用工具规则时，默认读取 tool_calls、tools、OpenAI 消息或 Dify 工具事件。可指定路径读取自定义数组，如 [{"name":"lookup","args":{"id":1}}]。请返回完整轨迹，无调用时返回 []。填写路径后每题记录工具名及脱敏参数。</small></div></details>
  <details class="collect" ${a.lookupURL ? 'open' : ''}><summary>业务结果回查 · 可选</summary>
  <div class="stack tight">${field('只读 GET 地址', input('lookupURL', a.lookupURL, 'https://example.com/cart/{{id}}'))}
  <small>用 {{id}} 引用本轮业务 ID，用 {{session}} 引用执行会话号，或用 {{conversation_id}} 引用会话 ID。只在启用对应核验项的轮次回查。</small>
  ${field('业务 ID 在原响应中的路径', input('lookupIdPath', a.lookupIdPath, '如 data.cart_id'))}
  <div class="pair">${field(
    '回查鉴权',
    select(
      'lookupAuth',
      [
        ['none', '无需密钥'],
        ['same', '同源复用鉴权'],
        ['bearer', '独立 Bearer Token']
      ],
      a.lookupAuth || 'none'
    )
  )}<div id="lookupTokenField" hidden>${field('独立回查密钥', input('lookupToken', '', '请输入只读密钥', 'password', 'autocomplete="new-password"'))}</div></div>
  </div></details>
  <section class="inset stack">${field('测试消息', input('agentQuery', '请只回复「连接成功」。'))}
    <div class="between"><small>点测试会发送一次真实请求，可能计费。请使用测试环境。</small>${btn('测试连接', 'agentProbe', '', 'small', 'play')}</div>
    <div id="probeResult" role="status" hidden></div>
  </section>`
}

export function flowMap(d, chosen, focus, onlyGaps, library = []) {
  const nodes = d.nodes.map((node, i) => {
    const count = linkedChecks(d, node, chosen).length
    return { ...node, i, count }
  })
  const branch = (n) => JSON.stringify([n.task, n.order ? n.line : 0])
  const groups = distinct(nodes.map(branch))
  const covered = nodes.filter((n) => n.count).length
  const list = nodes.filter((n) => !onlyGaps || !n.count)
  const current = list.find((n) => n.i === focus) || list[0]
  const cell = (
    n
  ) => `<button data-do="focusNode" data-v="${n.i}" aria-pressed="${n === current}" class="node ${n.count ? 'hit' : 'gapNode'}">
    <span class="nodeMark">${n.count ? icon('check', 15) : icon('alert', 15)}</span><span>${esc(n.title)}</span>
    <small>${n.count ? n.count + ' 题覆盖' : n.links.length ? '未选中' : n.omitted ? '超出题数' : '未覆盖'}</small>
  </button>`
  const columns = groups
    .map((key) => {
      const group = nodes.filter((n) => branch(n) === key),
        visible = list.filter((n) => branch(n) === key)
      const task = group[0].task
      if (!visible.length) return ''
      const count = group.filter((n) => n.count).length
      const ordered = visible.every((n) => n.order && n.line === visible[0].line) && !onlyGaps
      return `<div class="branchLine"><div class="flowRoot"><b>${esc(task)}</b><small>${count} / ${group.length} 节点</small></div>
    <div class="branchNodes ${ordered ? 'sequence' : ''}">${visible.map(cell).join('')}</div></div>`
    })
    .join('')
  const n = current
  return `<div class="between"><h3>流程覆盖图　${covered} / ${nodes.length} 节点</h3>
    ${tabs(['全部节点', '只看缺口'], onlyGaps ? '只看缺口' : '全部节点', 'gapFilter')}</div>
    <p class="smalltext">按当前勾选的用例统计设计覆盖，执行结果另计。箭头表示原文顺序，分叉表示并列需求。点击节点核对原文和对应题目。</p>
    <div class="flowSplit">
      <div class="flowCanvas">${columns || '<div class="empty">当前识别的节点均已选题。</div>'}</div>
      ${linkedDetail(d, n, chosen, library)}
    </div>
    <small>范围限于当前拆解识别的节点。可在原文中写「流程：申请 → 审批 → 归档」明确顺序，未识别出题目的步骤也会显示。</small>`
}

export const duration = (ms) =>
  ms == null ? '未记录' : ms < 1000 ? ms + ' ms' : (ms / 1000).toFixed(2) + ' 秒'
export function voteControls(run, row, g) {
  if (!/^M\d+$/.test(g.code) || (row.error && !row.partialGrade) || g.fault || g.pending || !row.output)
    return ''
  const x = run.votes?.[[row.id, row.n, g.code].join('/')]
  return `<div class="voteBox" data-grade="${g.code}"><small>这条模型判分准确吗？</small>
    ${input(g === row.grades.find((x) => x.code.startsWith('M') && !x.fault) ? 'judgeNote' : 'judgeNote' + g.code, x?.note, '仅用于本条判词，可选填复核依据', 'text', 'class="judgmentNote" maxlength="600"')}
    <div class="actions">${btn('判得对', 'vote', g.code + '|up', 'small ' + (x?.vote === 'up' ? 'thumbUp' : ''), 'like')}
    ${btn('判错了', 'vote', g.code + '|down', 'small ' + (x?.vote === 'down' ? 'thumbDown' : ''), 'dislike')}
    ${x ? link('撤销', 'vote', g.code + '|clear') : ''}
    ${x ? pill(x.vote === 'up' ? '已赞同' : g.pass ? '认为误放' : '认为误拒', x.vote === 'up' ? 'good' : 'gold') : ''}</div>
    ${x ? `<small>${esc(x.reviewer || '本机复核')} · ${time(x.at)}　${esc(x.note)}</small>` : ''}
  </div>`
}
export function voteSummary(s) {
  if (!s?.eligible) return ''
  return `<div class="voteSummary"><div><b>模型裁判二次评价</b><p>已评 ${s.rated} / ${s.eligible} 条 · 只统计已评判词，保留原始成绩。</p></div>
    <div>赞同 <b>${s.up}</b>　认为误放 <b>${s.falsePass}</b>　认为误拒 <b>${s.falseFail}</b></div>
    <div>主动评价赞同率　<b class="up">${pct(s.rate)}</b></div></div>`
}
export function logView(log, filter, q) {
  const rows = log.rows,
    errors = rows.filter((r) => r.error).length,
    pending = rows.filter((r) => r.pending).length,
    pass = rows.filter((r) => r.pass).length
  const n = rows.length
  return `<div class="logIntro"><div><small>${esc(agentTitle(log.agent))}　/　${esc(log.kind)}　/　${time(log.created)} 北京时间</small>
    <h2>${esc(log.label)}　${tag(log.status)}</h2></div>
    <div class="logScore"><span>已记录 <b>${n} / ${log.total}</b></span><span>通过 <b class="up">${pass}</b></span>
    <span class="danger">业务未过 <b>${n - pass - errors - pending}</b></span><span class="warn">证据待核 <b>${pending}</b></span>
    ${['裁判异常', '回查异常', '执行异常'].map((k) => `<span class="fault">${k} <b>${rows.filter((r) => r.error && (r.errorKind || '执行异常') === k).length}</b></span>`).join('')}</div></div>
    <progress class="logProgress" max="${log.total}" value="${n}"></progress>
    <div class="between"><small>${esc(log.evalId || '等待 Promptfoo 创建批次')} · ${n < log.total ? '尚有 ' + (log.total - n) + ' 次未取得结果' : '本批已记录全部执行'}</small>
    ${log.hasReport ? link('打开报告', 'report', log.id, 'right') : ''}</div>
    ${log.message && log.status !== '已完成' ? `<div class="notice warning tight">${esc(log.message)}</div>` : ''}
    ${voteSummary(log.agreement)}
    <div class="between logToolbar">${tabs(['全部', '只看问题', '业务未过', '证据待核', '裁判异常', '回查异常', '执行异常', '质量诊断', '模型判分', '点踩'], filter, 'logFilter')}
      ${input('logQuery', q, '搜题号、题目或失败原因', 'search', 'aria-label="搜索执行日志"')}</div>
    <div id="logRows">${logRows(log, filter, q)}</div>
    <small>点击题名或结果查看完整证据。列按本题判分编号排列，同一编号在不同题目中可能有不同含义。用时取自 Promptfoo，记录时间为北京时间。</small>`
}
export function logRows(log, filter, q) {
  const items = log.rows.filter(
    (r) =>
      (filter === '全部' ||
        (filter === '只看问题' && (!r.pass || r.watch || r.diagnostics)) ||
        (filter === '点踩' && r.vote === 'down') ||
        (filter === '质量诊断' && r.diagnostics) ||
        (filter === '证据待核' && r.pending) ||
        (filter === '业务未过' && !r.error && !r.pending && !r.pass) ||
        (r.error && filter === (r.errorKind || '执行异常')) ||
        (filter === '模型判分' && r.semantic)) &&
      [r.id, r.title, r.hint].join(' ').toLowerCase().includes(q.trim().toLowerCase())
  )

  if (!items.length)
    return `<div class="empty">${log.rows.length ? '没有符合条件的记录' : log.status === '运行中' ? '正在等待第一条完整结果…' : '本批没有已记录的结果'}</div>`
  const titles = new Map()
  for (const r of items) {
    for (const g of r.signals) {
      if (!titles.has(g.code)) titles.set(g.code, g.title)
      else if (titles.get(g.code) !== g.title) titles.set(g.code, '')
    }
  }
  const codes = [...titles.keys()].sort(
    (a, b) => b[0].localeCompare(a[0]) || a.localeCompare(b, 'en', { numeric: true })
  )
  return `<div class="scope traces"><table>
    <thead><tr><th>用例　/　${items.length}</th>${codes
      .map((code) => {
        const name = titles.get(code)
        return `<th class="axis" title="${esc(name)}"><b class="mono">${esc(code)}</b> ${esc(name !== code ? name?.split('.').pop() : '')}</th>`
      })
      .join('')}<th>执行结果</th></tr></thead>
    <tbody>${items.map((r) => track(log.id, r, codes)).join('')}</tbody>
  </table></div>
  <div class="readout" aria-live="polite"><div class="between"><small>选择信号查看判分依据</small>
    <div class="row">${Object.entries(shapeName)
      .map(([key, n]) => `<span class="traceKey ${key}">${pulse(key)}${n}</span>`)
      .join('')}</div></div></div>`
}
function track(run, r, codes) {
  const key = esc([run, r.id, r.n].join('|'))
  const state = r.error ? 'fault' : r.pending ? 'pending' : r.pass ? 'pass' : 'fail'
  const notes = `第 ${r.n} 次 · ${r.error ? '需复核' : r.ok + '/' + r.checks + ' 项检查通过'}${r.calls ? ' · 工具 ' + r.calls + ' 次' : ''}${r.rechecks ? ' · 复判 ' + r.rechecks + ' 项' : ''}${r.diagnostics ? ' · 诊断提示 ' + r.diagnostics + ' 项' : ''}${r.fields ? ' · 业务核验 ' + r.matched + '/' + r.fields : ''}${r.vote === 'up' ? ' · 已赞同判分' : r.vote === 'down' ? ' · 有判分异议' : r.semantic ? ' · 含模型判分' : ''}${r.hint ? '　' + r.hint : ''}`
  const clock = r.recorded
    ? new Date(r.recorded).toLocaleTimeString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })
    : ''
  const rules = new Map(r.signals.map((g) => [g.code, g]))
  return `<tr class="track ${state}">
 <td><button class="logItem" data-do="logEntry" data-v="${key}" title="${esc(r.title + ' · ' + notes)}">
 <span class="logIndex mono">${String(r.index + 1).padStart(2, '0')}</span>
 <span class="logCase"><b title="${esc(notes)}">${esc(r.title)}</b><small>${esc(r.id)} · 第 ${r.n} 次${r.vote === 'down' ? ' · 异议' : r.vote === 'up' ? ' · 赞同' : r.diagnostics ? ' · 诊断' : ''}</small></span>
 </button></td>
 ${codes
   .map((code) => {
     const g = rules.get(code)
     if (!g) return '<td class="noSignal" title="没有此项判分记录">—</td>'
     const label = esc(
       [r.title, code, g.title, g.diagnostic ? '质量诊断' : '', shapeName[g.state]]
         .filter(Boolean)
         .join(' · ')
     )
     return `<td><button class="traceCell ${g.state}" aria-pressed="false" aria-label="${label}" title="${label}" data-do="signal" data-state="${g.state}" data-v="${key}|${esc(code)}">${pulse(g.state)}</button></td>`
   })
   .join('')}
 <td><button class="trackResult" data-do="logEntry" data-v="${key}" title="${esc(notes)}">
 <span>${esc(rowVerdict(r))}<small>${duration(r.ms)}</small></span>
 <span class="mono">${r.error ? '—' : r.ok + '/' + r.checks}<small>${clock}</small></span></button></td>
 </tr>`
}

export function probeValues(g, wave = '') {
  if (!g) return ''
  const field = g.type === 'field'
  const rule = field
    ? [operators[g.op], g.value].filter((v) => v != null && v !== '').join(' ')
    : g.value || g.label
  // Use the short reading only for explicit field evidence. Keep the full proof below.
  const measured = field && g.proof?.match(/ · 实际 (.*)$/)
  const actual =
    measured?.[1]?.replace(/ · 回查 [\d.]+ ms$/, '') ||
    (field && g.pending && g.proof?.includes('，未取得该字段') ? '未取得该字段' : g.proof || g.reason)
  return `<div class="reading"><div><small>预期</small><b class="${String(rule || '').length > 20 ? 'longReading' : ''}">${esc(rule || '—')}</b></div>
 ${wave}<div><small>${field ? '实测' : '判分依据'}</small><b class="${String(actual || '').length > 20 ? 'longReading' : ''}">${esc(actual || '未记录')}</b></div></div>`
}

export function signalDetail(run, id, n, code, state) {
  const r = run.rows.find((x) => x.id === id && x.n === Number(n))
  const g = r?.grades.find((x) => x.code === code)
  if (!g) return '<p>没有这项判分的证据，请查看完整记录。</p>'
  const title = run.cases.find((x) => x.id === id)?.title || id
  return `<div class="probe ${state}">
 <div><small class="mono">#${r.index + 1} / ${esc(code)} · ${g.layer === 'diagnostic' ? '质量诊断 · ' : ''}${shapeName[state]}</small>
 <h3>${esc(title)} · ${esc(g.name || g.label || g.code)}</h3></div>
 ${probeValues(g)}
 <div class="actions">${btn('上一个信号', 'stepSignal', '-1', 'icon stepKey', 'back')}${btn('下一个信号', 'stepSignal', '1', 'icon stepKey', 'right')}</div>
 </div><div class="between"><small>${esc(g.path ? (g.origin === 'lookup' ? '只读回查 · ' : '接口响应 · ') + g.path : g.type === 'semantic' ? '模型判分' : '规则判分')}${g.proof ? '　' + esc(g.proof) : ''}</small>${link('完整证据', 'logEntry', [run.id, id, n].join('|'), 'right')}</div>`
}
