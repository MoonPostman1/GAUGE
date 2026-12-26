import {
  logoField,
  panorama,
  segments,
  distribution,
  pulse,
  forecast,
  dialField,
  syncDial,
  bindDials,
  adjustDial
} from './instruments.js'
import {
  freezeForm,
  suiteList,
  suiteDetails,
  suiteName,
  gateForm,
  readPolicy,
  releaseCard,
  queueView,
  toolTimeline
} from './release.js'
import { editor, readRules, alterRule, breakdown, checkLabels, verdicts } from './assessment.js'
import { diagram, toolbar, resizeChart, saveChart, linkedChecks } from './flow-view.js'
import { counts, liveChecks, formal, prioritize, rowVerdict } from './criteria.mjs'
import {
  $,
  $$,
  esc,
  icon,
  btn,
  link,
  pill,
  tag,
  time,
  pct,
  delta,
  rate,
  opts,
  head,
  table,
  tabs,
  field,
  input,
  area,
  select,
  stat,
  value,
  distinct
} from './widgets.js'
import { protocols, agentTitle, portable, address, mismatch } from './protocols.mjs'
import {
  agentList,
  agentForm,
  keyStatus,
  flowMap,
  logView,
  logRows,
  signalDetail,
  probeValues,
  voteControls,
  voteSummary,
  duration
} from './panels.js'
bindDials()
const modal = $('#editor')
let db,
  page = 'home',
  rep,
  viewId = '',
  baseId = '',
  errorTimer,
  activeId = '',
  filter = '全部',
  level = '全部级别',
  group = '全部来源',
  status = '全部状态',
  task = '全部任务',
  query = '',
  selected = new Set(),
  draftData,
  docText = '',
  docName = '',
  docAI = false,
  docLimit = 20,
  autoPilot = 0,
  chosen = new Set(),
  editItem,
  editIndex,
  editNode,
  runOpt = {},
  tab = '全部批次',
  incidentFilter = '本批问题',
  evidence
let inspectedAgent = '',
  agentDraft = {},
  chartIndex = -1,
  expanded = false,
  chartScale = 'width',
  nodeFocus = 0,
  gapOnly = false,
  selectedAgent = '',
  logData,
  logId = '',
  logQuery = '',
  logFilter = '全部',
  followLog = true,
  logRequest = 0
const pages = {
  home: '评测总览',
  agents: 'Agent 接入',
  doc: 'PRD 设计',
  book: '用例库',
  play: '运行评测',
  logs: '过程日志',
  report: '评测报告',
  search: '问题与抽查'
}
const currentCase = (id) => db.cases.find((c) => c.id === id)
let frozenSet, inspectedSet, freezeSelection, queueTab
const planCase = (id) => (runOpt.suiteId ? frozenSet.cases.find((c) => c.id === id) : currentCase(id))
const byId = (id) => db.runs.find((r) => r.id === id)
const regular = () => db.runs.find((r) => r.kind === '全量') || db.runs[0]
import {
  downloadCases,
  readCases,
  urlFor,
  projectId,
  chooser,
  profileData,
  profileFields,
  mark
} from './projects.js'
let designModel = '',
  incoming = []
function toast(msg, bad = false) {
  const t = $('#toast')
  if (modal.open) modal.append(t)
  else document.body.append(t)
  clearTimeout(errorTimer)
  t.textContent = msg
  t.className = bad ? 'fail' : ''
  t.hidden = false
  errorTimer = setTimeout(() => {
    t.hidden = true
  }, 4400)
}
async function api(path, body) {
  const r = await fetch(
    urlFor(path),
    body
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Eval': 'studio' },
          body: JSON.stringify(body)
        }
      : {}
  )
  const data = await r.json()
  if (!r.ok) throw Error(data.error || '请求未完成')
  return data
}
function dialog(title, content, footer = '') {
  document.body.append($('#toast'))
  modal.innerHTML = `<div class="between dhead"><h2>${esc(title)}</h2>${btn('', 'close', '', 'icon', 'close')}</div><div class="inside stack">${content}</div>${footer ? '<div class="dfoot row end">' + footer + '</div>' : ''}`
  if (!modal.open) modal.showModal()
  modal.scrollTop = 0
}
modal.addEventListener('close', () => {
  if ($('#toast')) document.body.append($('#toast'))
  if (!modal.open) for (const el of modal.querySelectorAll('input[type=password]')) el.value = ''
})
function frame() {
  const name = db.settings.name
  document.title = name + ' · ' + pages[page]
  $('#bar').innerHTML = `
    <div class="brand"><button data-do="overview" aria-label="评测总览" class="homeMark">${mark}<b>GAUGE</b></button>
      <nav aria-label="页面导航"><details id="pageMenu">
        <summary class="active" data-v="${page}">${pages[page]}</summary>
        <div class="destinations">${Object.entries(pages)
          .map(([id, title]) => btn(title, 'nav', id, id === page ? 'current' : '', id))
          .join('')}
          <small>本机工作区 · 由 Promptfoo 驱动</small></div>
      </details></nav>
    </div>
    <div class="row projectTitle">
      <button type="button" class="link switcher" data-do="switchProject" aria-label="切换项目" title="切换项目">
      ${icon('layers')}<b>${esc(name)}</b><span>${esc(db.project.environment)}</span></button>
      ${link('产品设置', 'projectEdit')}${link('评测设置', 'settings', '', 'gear')}
    </div>`
  $('#page').dataset.page = page
  live()
}
function live() {
  const r = db.current,
    ongoing = r?.status === '运行中'
  $('#live').innerHTML =
    db.warnings.map((w) => `<div class="notice warning runbox">${esc(w)}</div>`).join('') +
    (!r ||
    (!ongoing &&
      page !== 'play' &&
      page !== 'doc' &&
      !['运行异常', '试跑未过', '试跑待复核', '已中断'].includes(r.status))
      ? ''
      : `<div class="notice runbox between ${r.status === '已完成' || ongoing ? '' : 'warning'}"><div><b>${esc(agentTitle(r.agent))} · ${esc(r.label)} · ${r.kind} ${r.status}</b>　${esc(r.message || '')}${ongoing ? `<progress value="${r.done}" max="${r.total}"></progress>　${r.done} / ${r.total} ${r.follow ? ' · 全过后自动全量' : ''}` : ''}</div>${page !== 'logs' ? link('过程日志', 'openLogs', r.id, 'logs') : ''}${ongoing ? btn('停止', 'cancel', r.id, 'small danger') : byId(r.id) ? link('查看报告', 'report', r.id, 'right') : ''}</div>`)
}
async function refresh() {
  db = await api('state')
  if (!db.agents.some((a) => a.id === selectedAgent)) selectedAgent = db.agents[0]?.id || ''
  if (!viewId) viewId = regular()?.id
}
async function go(target, id = '', keep = false) {
  if (modal.open) modal.close()
  if (page === 'doc' && $('#prdText')) captureDoc()
  if (target !== 'doc') expanded = false
  if (page === 'play' && target !== 'play' && target !== 'report') readPlan()
  if (target === 'logs') {
    logId = id || (followLog && db.current?.id) || logId || batches()[0]?.id || ''
    if (logData?.id !== logId) logData = null
  }
  if (target !== 'logs' && id && id !== viewId) {
    viewId = id
    baseId = ''
    incidentFilter = '本批问题'
  }
  page = target
  if (['report', 'search'].includes(page) && viewId)
    rep = await api('report?id=' + encodeURIComponent(viewId) + '&baseline=' + encodeURIComponent(baseId))
  frame()
  $('#page').innerHTML = {
    home,
    agents: () => agentList(db, inspectedAgent),
    logs: logsPage,
    doc: designPage,
    book: library,
    play: runner,
    report: reportPage,
    search: reviewPage
  }[page]()
  if (page === 'agents' && inspectedAgent)
    $('.agentRow[aria-pressed=true]')?.scrollIntoView({ block: 'nearest' })
  if (page === 'logs') $('#logBatch')?.setAttribute('aria-label', '评测批次')
  if (page === 'doc' && draftData) resizeChart(chartScale, nodeFocus)
  if (page === 'logs' && logId) await refreshLog()
  if (page === 'play' && db.current?.status === '运行中') await previewLog(db.current)
  if (!keep) window.scrollTo(0, 0)
  const path =
    '#' +
    page +
    (page === 'logs' && logId
      ? '/' + encodeURIComponent(logId)
      : ['report', 'search'].includes(page) && viewId
        ? '/' + encodeURIComponent(viewId)
        : '')
  if (path !== location.hash) history.pushState(null, '', path)
}
function metrics(r) {
  const s = r.score
  return `<div class="metrics">${stat('执行通过率', pct(s.rate), '', rate(s) + ' 次通过 · 业务未过 ' + s.failed + ' · 未决 ' + (s.errors + s.pending), 'check')}
 ${stat('至少过一次 · pass@' + r.k, s.any, '/ ' + s.size, '每题 ' + r.k + ' 次，答对过就计入', 'target')}
 ${stat('每次都过 · pass^' + r.k, s.all, '/ ' + s.size, '有 ' + (s.any - s.all) + ' 题表现不稳定', 'layers')}
 ${stat('问题与观察', typeof r.issues === 'number' ? r.issues : r.issues.length, '项', s.ok + ' / ' + s.checks + ' 项有效检查通过', 'search')}</div>`
}
function overview(points, idx, r) {
  const { any, all, size } = r.score
  return (
    panorama(points, idx, r) +
    `<div class="metrics">
  ${stat('至少过一次 · pass@' + r.k, any, '/ ' + size, '每题 ' + r.k + ' 次，答对过就计入', 'target')}
  ${stat('每次都过 · pass^' + r.k, all, '/ ' + size, any - all + ' 题表现不稳定', 'layers')}
  ${stat('问题与观察', r.issues, '项', '业务未过 ' + r.score.failed + ' · 未决 ' + (r.score.errors + r.score.pending), 'alert')}
  ${stat('抽查进度', r.reviewed, '/ ' + r.sample.ids.length, '待抽查 ' + (r.sample.ids.length - r.reviewed) + ' 题', 'search')}
  </div>`
  )
}
function historyTable(rows) {
  return table(
    ['评测批次', '范围', '执行通过', '每次都过', '问题', '抽查进度', ''],
    rows
      .map(
        (r) =>
          `<tr><td class="title">${link(r.label, 'report', r.id)}<small>${esc(agentTitle(r.agent))} · ${time(r.created)} · ${esc(db.project.name)}</small></td><td class="nowrap">${tag(r.kind)}　${r.score.size} 题 × ${r.k}</td><td class="nowrap">${segments(r.score.rate)}<b class="${r.score.rate === 1 ? 'up' : ''}">${rate(r.score)}</b>　${pct(r.score.rate)}</td><td>${r.score.all} / ${r.score.size}</td><td>${r.issues ? pill(r.issues + ' 项', 'gold') : '—'}</td><td>${link(r.reviewed + ' / ' + r.sample.ids.length + ' 题', 'review', r.id)}</td><td class="right">${link('报告', 'report', r.id, 'right')}</td></tr>`
      )
      .join('')
  )
}
function home(index) {
  const latest = regular()
  const points = db.runs
    .filter((x) => x.kind === '全量' && x.agent.id === latest?.agent.id)
    .slice(0, 7)
    .reverse()
  const idx = index ?? points.length - 1
  const r = points[idx] || latest
  const recent = db.runs[0]
  const issues = db.issues.filter((x) => x.run === r?.id),
    fresh = db.cases.filter((c) => c.status === '草稿')
  const toReview = r ? r.sample.ids.length - r.reviewed : 0
  const entry = (ico, cls, title, text, button) =>
    `<div class="entry"><i class="${cls}">${icon(ico, 18)}</i><div class="detail"><h3>${esc(title)}</h3><p>${esc(text)}</p></div>${button}</div>`
  return (
    head(
      r ? r.label : '评测总览',
      r
        ? agentTitle(r.agent) +
            (r === latest ? ' · 最近' : ' · ') +
            r.kind +
            '　' +
            time(r.created) +
            '　' +
            r.score.size +
            ' 道题，每题 ' +
            r.k +
            ' 次'
        : '先接入自己的 Agent，再为它设计第一组对话题',
      btn('接入 Agent', 'nav', 'agents', '', 'agents') +
        (db.documents.length ? btn('最近流程', 'openDocument', db.documents[0].revision, '', 'doc') : '') +
        btn('从 PRD 设计', 'nav', 'doc', '', 'spark') +
        btn('新建评测', 'nav', 'play', 'primary', 'play')
    ) +
    `<div class="stack">
 ${
   r
     ? `<div id="overview">${overview(points, idx, r)}</div>`
     : `<div class="split guide"><div class="scope ribbon">${logoField()}</div><section class="card"><h2>完成第一轮评测</h2>
 ${entry('agents', '', '接入测试环境', db.agents.length ? '已配置 ' + db.agents.length + ' 个连接' : '用测试账号验证请求与回复。', link('接入', 'nav', 'agents'))}
 ${entry('doc', '', '检查流程与证据', db.documents.length ? '已保存 ' + db.documents.length + ' 份流程' : '导入 PRD，逐节点补齐用例和判分规则。', link('设计', 'nav', 'doc'))}
 ${entry('play', '', '先试跑，再全量', '先用一两题核实结果，再运行选定题集。', link('运行', 'nav', 'play'))}</section></div>`
 }
 <section class="card follow"><div class="between"><h2>复盘与跟进</h2>${link('查看全部', 'nav', 'search')}</div>
 ${entry(
   'alert',
   'gold',
   !r ? '还没有已完成的批次' : issues.length ? '有 ' + issues.length + ' 项问题或观察' : '本批未发现问题',
   distinct(issues.map((x) => x.id + ' ' + x.title))
     .join('、')
     .slice(0, 65) || (r ? '仍可抽查答对的题，找出遗漏。' : '先新建一条对话题，并核对第一份试跑结果。'),
   r ? link('复盘', 'review', r.id) : ''
 )}
 ${entry('search', 'cold', '待抽查 ' + toReview + ' 题', r ? '按 ' + r.sample.percent + '% 抽取，逐次查看原话与得分。' : '暂无待抽查批次', r ? link('抽查', 'sampleTab', r.id) : '')}
 ${recent?.kind === '试跑' ? entry('play', 'good', '最近试跑 · ' + rate(recent.score), recent.label, link('查看', 'report', recent.id)) : entry('book', 'good', '用例库 · ' + db.cases.length + ' 题', fresh.length + ' 题待确认，' + db.cases.filter((c) => c.levels.includes('错题级')).length + ' 道错题持续回归。', link('管理', 'nav', 'book'))}
 </section>
 <section class="card flat"><div class="pad between"><h2>评测记录</h2>${tabs(['全部批次', '全量', '试跑'], tab, 'historyTab')}</div>${historyTable(db.runs.filter((r) => tab === '全部批次' || r.kind === tab))}</section></div>`
  )
}
function captureDoc() {
  selectedAgent = value('docAgent')
  docText = value('prdText')
  docName = value('docName')
  docLimit = value('limit')
  docAI = $('#ai').checked
  designModel = value('designer')
  autoPilot = Number(value('afterDesign'))
}
function designPage() {
  const d = draftData
  const missing = (d?.items || []).flatMap((c, i) =>
    liveChecks(c).some((r) => r.type === 'field' && !r.path) ? [{ c, i }] : []
  )
  const designers = db.agents.filter((a) => a.type === 'openai' && a.ready)
  const models = [
    ['', '选择用于拆解的模型'],
    ...designers.map((a) => [a.id, agentTitle(a) + ' · ' + a.model])
  ]
  const stored = db.documents
    .map((doc) =>
      btn(
        doc.name + ' · v' + doc.version + ' · ' + doc.count + ' 题 · ' + time(doc.updated),
        'openDocument',
        doc.revision,
        'small',
        'doc'
      )
    )
    .join('')
  const item = (
    c,
    i
  ) => `<div id="proposal-${i}" class="entry"><label class="choice"><input type="checkbox" data-choose="${i}" ${chosen.has(i) ? 'checked' : ''}></label><div class="detail"><div class="path">${esc(distinct([c.task, ...(c.path || []), c.branch].filter(Boolean)).join(' › '))}</div><h3>${esc(c.title)} ${c.existing ? pill('已关联 ' + c.existing, 'good') : pill('草稿', 'cold')}</h3><p class="prose">${esc(c.question)}</p>${c.warning ? '<div class="notice warning tight">' + esc(c.warning) + '</div>' : ''}<p class="tight"><b>预期</b>　${esc(c.expected)}</p>
 <details class="collect"><summary class="smalltext">${breakdown(c.checks)} · ${esc(c.source)}</summary>${c.evidence ? '<div class="source">' + esc(c.evidence) + '</div>' : ''}${checkLabels(c.checks)}</details></div>${c.existing ? link('查看', 'edit', c.existing) : link('编辑', 'editDraft', i)}</div>`
  return (
    head(
      '从 PRD 设计用例',
      '按业务、流程和步骤拆解。新题先存为草稿，已有题直接关联。',
      (d ? btn('业务全流程图', 'goToSection', 'designOutput', '', 'doc') : '') +
        btn('手动新建', 'new', '', '', 'add')
    ) +
    `<div class="stack">
${stored ? `<section class="card stack"><h2>已保存流程</h2><div class="stored">${stored}</div></section>` : ''}
<section class="card" id="importDesign"><div class="between"><h2>导入需求</h2><div class="actions">${link('流程示例', 'flowExample')}<input type="file" hidden id="file" accept=".docx,.md,.txt,.markdown">${btn('导入文件', 'file', '', 'small', 'doc')}</div></div>
<div class="pair"><div class="stack">${field('文档名称', input('docName', docName, '如 点餐流程 v1.2'))}${area('prdText', docText, d ? 6 : 12, '粘贴 PRD、流程或验收条件，也可导入 Word、Markdown 或 TXT。\n\n## 点餐\n流程：查菜单 → 加入购物车 → 确认下单\n用户问“加一份面到购物车”，预期：回查字段：cart.items.0.qty = 1')}</div>
<div class="stack"><div class="inset"><b>本地拆解</b><p>用箭头标出流程，用引号标出用户原话。可写明「响应字段：order.status = paid」。保存后可继续编辑流程和关联。</p></div>
<label class="choice block"><input type="checkbox" id="ai" ${!designers.length ? 'disabled' : ''} ${docAI && designers.length ? 'checked' : ''}><span><b>用模型理解产品、补充边界与异常场景</b><small>${designers.length ? '开启后点击拆解，会把产品背景、约束、样例、契约与文档发送给所选模型。请先脱敏，调用可能计费。' : '先在 Agent 接入中添加 OpenAI 兼容连接即可启用。'}</small></span></label>
${designers.length ? select('designer', models, designModel) : link('接入设计模型', 'nav', 'agents')}
<label class="choice"><input type="checkbox" id="redesign">重新拆解同一份文档，沿用可匹配的手动关联</label>
 <div class="between"><label class="row">最多设计 ${input('limit', docLimit, '', 'number', 'class="narrow" min="1" max="60"')} 题</label>${btn('拆解并设计', 'generate', '', 'primary', 'spark')}</div>
 ${agentPicker('docAgent', selectedAgent)}<div class="between"><span>设计完成后</span>${select(
   'afterDesign',
   [
     [0, '只看草稿'],
     [1, '保存并试跑第 1 题'],
     [2, '保存并试跑前 2 题']
   ],
   autoPilot
 )}</div>
<small>本地最多 60 题。模型最多 20 题、36,000 字。自动试跑会保存草稿，向被测端发送问题。涉及模型判分或证据待补的用例请手动设置试跑。</small></div></div></section>
 ${
   d
     ? `<section class="card" id="designOutput"><div class="between"><h2>${esc(d.name)} · ${d.items.length} 题</h2><div class="actions">${d.risks?.length ? btn('需关注 · ' + d.risks.length + ' 项', 'goToSection', 'designNotes', 'small warn') : ''}${missing.length ? btn('待配置业务证据 · ' + missing.length + ' 题', 'goToSection', 'designNotes', 'small warn') : ''}${btn('导入需求', 'goToSection', 'importDesign', 'small', 'doc')}${link('全选', 'chooseAll')}${link('清空选择', 'chooseNone')}</div></div><p>${esc(d.focus)} ${d.found > d.items.length ? '已找到 ' + d.found + ' 条，仅展示前 ' + d.items.length + ' 条。' : ''}</p>
<section id="flowMap" class="${expanded ? 'expanded' : ''}">${drawMap()}</section>
<div id="designNotes">${d.designer ? `<div class="inset tight"><b>${esc(d.designer)} · ${d.version ? '已存 v' + d.version : '待保存'}</b><p>${esc(d.summary)}</p>${missing.length ? `<div class="notice warning tight">待配置业务证据 · ${missing.length} 题<div class="stored">${missing.map(({ c, i }) => link(c.title, c.existing ? 'edit' : 'editDraft', c.existing || i)).join('')}</div><small>在业务字段核验中选择来源、路径和预期值。需要回查时，请同时在 Agent 连接中配置只读接口。</small></div>` : ''}${(d.risks || []).map((r) => '<p>需关注　' + esc(r) + '</p>').join('')}${d.changes ? '<p>本次与上一份同名需求相比　' + (d.changes.length ? d.changes.map(esc).join('、') : '没有识别到节点变化') + '</p>' : ''}${d.retained ? '<small>保留 ' + d.retained + ' 处关联</small>' : ''}</div>` : ''}</div>
 ${d.items.map(item).join('')}</section>
 <div class="sticky card between"><b id="picked">已选 ${chosen.size} 题</b><div class="actions">${btn(d.draft ? '保存流程与用例' : '保存到用例库', 'saveDraft', 'save')}${btn('入库并设置试跑', 'saveDraft', 'try', 'primary', 'play')}</div></div>`
     : ''
 }</div>`
  )
}
function filterCases() {
  return db.cases.filter(
    (c) =>
      (level === '全部级别' || c.levels.includes(level)) &&
      (group === '全部来源' || group === c.group) &&
      (task === '全部任务' || task === c.task) &&
      (status === '全部状态' || status === c.status) &&
      [c.id, c.title, c.task, c.owner, c.source, c.question, c.memo, c.expected]
        .join(' ')
        .toLowerCase()
        .includes(query.toLowerCase().trim())
  )
}
const tierStyle = (name) => ({ 黄金级: 'gold', 必过级: 'must', 错题级: 'miss', 挑战级: 'extra' })[name] || ''
function tierHeader() {
  return db.levels
    .map((l) => `<span class="tier ${tierStyle(l)}" title="${esc(l)}">${esc(l.replace(/级$/, ''))}</span>`)
    .join('')
}
function tierLights(c) {
  const label = esc(c.levels.join('、') || '未分级')
  return `<div class="tiers" role="img" title="${label}" aria-label="${label}">${db.levels.map((l) => `<span class="tier ${tierStyle(l)}"><i class="${c.levels.includes(l) ? 'lit' : ''}"></i></span>`).join('')}</div>`
}
function checkLamps(checks) {
  const { rules, llm } = counts(checks)
  const bars = (type, n) =>
    `<span class="${type}">${Array.from({ length: Math.min(n, 12) }, () => '<i></i>').join('')}</span>`
  return `<div class="checkLamps" aria-hidden="true">${bars('up', rules)}${bars('modelChecks', llm)}${bars('idle', Math.max(0, 8 - rules - llm))}</div>`
}
function library() {
  return (
    head(
      '用例库',
      '黄金级留作基准，必过级每次都要过，错题级防复发，挑战级探索新边界。每题可多选。',
      '<input hidden id="caseFile" accept=".json" type="file">' +
        btn('评测集版本', 'suites', '', '', 'layers') +
        btn('导入题集', 'importSet') +
        btn('从 PRD 设计', 'nav', 'doc', '', 'spark') +
        btn('手动新建', 'new', '', 'primary', 'add')
    ) +
    `<div class="stack">
 <div class="row tierFilters">${db.levels.map((l, i) => `<button class="tier ${tierStyle(l)}" aria-pressed="${level === l}" data-do="level" data-v="${esc(l)}" title="${['固定题面和检查，跨版本比较', '有一次未通过就标记风险', '复查旧问题，保留历史依据', '补充边界、越权和异常流程'][i]}"><i class="lit"></i>${esc(l)} <b class="mono">${db.cases.filter((c) => c.levels.includes(l) && c.status !== '已归档').length}</b></button>`).join('')}<small>不含已归档 · 可多级归类</small></div>
 <section class="card flat"><div class="toolbar pad">${input('q', query, '搜索题号、名称、原话或负责人', 'search', 'class="flex"')}${select('level', ['全部级别', ...db.levels], level)}${select('source', ['全部来源', ...distinct(db.cases.map((c) => c.group))], group)}${select('task', ['全部任务', ...distinct(db.cases.map((c) => c.task))], task)}${select('status', ['全部状态', '在用', '草稿', '已归档'], status)}${link('重置', 'reset')}</div><div id="bookRows">${bookRows()}</div></section></div>`
  )
}
function bookRows() {
  const cases = filterCases()
  return (
    `<div class="between pad inset"><div class="actions"><span>共 ${cases.length} 题，已选 ${selected.size} 题</span>${link('选中筛选结果', 'pickAll')}${link('清空', 'unselect')}</div><div class="actions">${btn('冻结评测集', 'freeze', '', 'small')}${btn('导出所选', 'exportSet', '', 'small')}${btn('批量维护', 'bulk', '', 'small')}${btn('补充用例', 'supplement', '', 'small', 'spark')}${btn('评测所选', 'toRun', '', 'primary small', 'play')}</div></div>` +
    table(
      [
        '',
        '用例与来源',
        '任务',
        '<div class="tiers">' + tierHeader() + '</div>',
        '状态',
        '判分项与运行方式',
        '操作'
      ],
      cases
        .map(
          (c) =>
            `<tr><td><input aria-label="选择 ${c.id}" type="checkbox" data-pick="${c.id}" ${selected.has(c.id) ? 'checked' : ''}></td><td class="title">${link(c.title, 'edit', c.id)}<small>${c.id} · v${c.version} · ${esc(c.source)} ${esc(c.owner)}</small></td><td class="nowrap">${esc(c.task)}</td><td>${tierLights(c)}</td><td>${tag(c.status)}</td><td class="nowrap">${breakdown(c.checks)} · ${portable(c) ? '启用中' : '已暂停'}${checkLamps(c.checks)}</td><td class="nowrap">${link('扩题', 'variant', c.id)}${c.status !== '已归档' ? link('试跑', 'tryCase', c.id) : ''}</td></tr>`
        )
        .join('')
    )
  )
}
function edit(c, i = null, node = null) {
  editNode = node
  editIndex = i
  editItem = structuredClone(c)
  const title = c.id
    ? c.id + ' · v' + c.version + '　维护用例'
    : editIndex != null
      ? '修改设计草稿'
      : '手动新建用例'
  dialog(
    title,
    `<div class="pair">${field('用例名称', input('title', c.title))}${field('所属任务', input('category', c.task, '如 搜索、推荐'))}</div>
 <div class="pair">${field('状态', select('stage', ['草稿', '在用', '已归档'], c.status))}${field('负责人', input('owner', c.owner))}</div>
 <div class="row">${db.levels.map((l) => `<label class="choice"><input name="levels" type="checkbox" value="${l}" ${c.levels.includes(l) ? 'checked' : ''}>${tag(l)}</label>`).join('')}</div>
 <div class="source">${esc(c.source || '手动创建')} ${c.parent ? ' · 关联 ' + esc(c.parent) : ''}${c.revision ? ' · ' + esc(c.revision) : ''}${c.evidence ? '<div class="tight">' + esc(c.evidence) + '</div>' : ''}</div>
${field('测试角色 · 用于记录场景，实际权限由连接账号决定', input('role', c.role, '如 访客、会员'))}
${field('用户原话 · 同一次对话每行一轮', area('question', c.question, 4))}
${field('预期表现', area('expected', c.expected, 3))}
 ${editor(c, db)}
 ${field('维护记录与历史问题', area('memo', c.memo, 2))}<div id="versions"></div>`,
    (c.id ? link('查看版本', 'versions', c.id, 'clock') : '') +
      '<span class="dim"></span>' +
      btn('取消', 'close') +
      btn(i !== null ? '更新草稿' : '保存用例', 'saveCase', '', 'primary')
  )
}
function readEdit() {
  const c = {
    ...editItem,
    title: value('title'),
    task: value('category'),
    status: value('stage'),
    owner: value('owner'),
    levels: $$('[name=levels]:checked').map((x) => x.value),
    memo: value('memo')
  }
  if (!c.title.trim() || !c.task.trim() || !c.levels.length) throw Error('请填写用例名、任务和级别')
  c.checks = readRules(db)
  Object.assign(c, { question: value('question'), expected: value('expected'), role: value('role') })
  return c
}
function bulk() {
  if (!selected.size) throw Error('请先勾选用例')
  dialog(
    '批量维护 ' + selected.size + ' 题',
    field('修改状态', select('newStatus', ['保持原样', '草稿', '在用', '已归档'])) +
      field('追加级别', select('newLevel', ['保持原样', ...db.levels])) +
      field('负责人', input('newOwner', '', '留空保持原样')),
    btn('保存更改', 'bulkSave', '', 'primary')
  )
}
function configure(ids, mode = 'auto') {
  if (!ids.length) throw Error('请先选择要评测的题目')
  if (ids.some((id) => currentCase(id)?.status === '已归档')) throw Error('请先恢复已归档的题')
  runOpt = { ids, mode, scope: '自选用例', agentId: selectedAgent }
  return go('play')
}
const scopeList = () => ['全部在用', ...db.levels, '自选用例']
function scopeIds(scope) {
  return scope === '自选用例'
    ? [...selected]
    : db.cases
        .filter(
          (c) =>
            c.status === '在用' &&
            liveChecks(c).length &&
            (scope === '全部在用' || c.group === scope || c.levels.includes(scope))
        )
        .map((c) => c.id)
}
function readPlan() {
  if (!$('#runName')) return
  Object.assign(runOpt, {
    agentId: value('targetAgent'),
    agentRevision: findAgent(value('targetAgent'))?.revision,
    judgeId: value('judgeAgent'),
    judgeRevision: findAgent(value('judgeAgent'))?.revision,
    label: value('runName'),
    change: value('change'),
    pilot: Number(value('pilot')),
    k: Number(value('k')),
    percent: Number(value('percent')),
    mode: value('mode'),
    notes: { ...runOpt.notes, ...Object.fromEntries($$('[data-note]').map((e) => [e.dataset.note, e.value])) }
  })
}
function estimate() {
  const { ids, k, mode, pilot, percent } = runOpt
  const pilotIds = mode === 'full' ? [] : ids.slice(0, pilot)
  const total = pilotIds.length + (mode === 'pilot' ? 0 : ids.length * k)
  const agent = findAgent(runOpt.agentId)
  const paused = ids.filter((id) => !liveChecks(planCase(id)).length)
  const blocked = ids.filter((id) => !canSend(planCase(id), agent))
  const graded = ids.some((id) => liveChecks(planCase(id)).some((x) => x.type === 'semantic'))
  const judges = graded
    ? db.agents.filter((a) => a.type === 'openai' && a.id !== runOpt.agentId && a.ready)
    : []
  const judge = judges.find((a) => a.id === runOpt.judgeId)
  const needsJudge = graded && !judge && db.judge === '未配置'
  const byType = (ids) =>
    ids.reduce(
      (s, id) => {
        const item = counts(planCase(id).checks)
        return { rules: s.rules + item.rules, llm: s.llm + item.llm }
      },
      { rules: 0, llm: 0 }
    )
  const warm = byType(pilotIds),
    full = byType(ids),
    repeat = mode === 'pilot' ? 0 : k
  const allChecks = ids.flatMap((id) => liveChecks(planCase(id)))
  const checks = allChecks.filter((r) => r.type === 'field')
  const excluded = ids.map(planCase).filter((c) => !formal(c, db.policy))
  const redCount = allChecks.filter((g) => g.layer === 'red').length
  const diagnostics = allChecks.filter((g) => g.layer === 'diagnostic').length
  return `<div class="between"><h2>执行预估</h2>${pill(ids.length + ' 题', 'good')}</div>
 ${forecast(pilotIds.length, total)}
 <div class="entry"><div class="detail"><b>先试跑</b><p>${pilotIds.length ? pilotIds.join('、') + '　各跑一次' : '跳过试跑'}</p></div><b>${pilotIds.length} 次</b></div>
 <div class="entry"><div class="detail"><b>选定范围全量执行</b><p>${mode === 'pilot' ? '仅试跑' : ids.length + ' 题 × ' + k + ' 次' + (mode === 'auto' ? '，试跑全过才开始' : '')}</p></div><b>${total - pilotIds.length} 次</b></div>
 <div class="entry"><div class="detail"><b>启用的判分项</b><p>规则裁判 ${warm.rules + full.rules * repeat} 项次 · LLM 裁判初判 ${warm.llm + full.llm * repeat} 次，每次判分最多重试 2 次，含独立复判最多 ${6 * (warm.llm + full.llm * repeat)} 次请求</p></div></div>
 <div class="entry"><div class="detail"><b>全量门禁范围 · 正式 ${ids.length - excluded.length} 题</b><p>全部题含红线 ${redCount} 项 · 质量诊断 ${diagnostics} 项</p>
 ${excluded.length ? `<details><summary>挑战级仅观察 ${excluded.length} 题 · 红线仍生效</summary><small>${esc(excluded.map((c) => c.title).join('、'))}</small></details>` : ''}
 ${ids.length && excluded.length === ids.length ? '<p class="warn">暂无正式题。请调整用例级别或在项目门禁中纳入挑战题。</p>' : ''}</div></div>
 <div class="entry"><div class="detail"><b>抽查原始回答</b><p>按题随机抽样，可在结束后调整</p></div><b>${Math.ceil(((mode === 'pilot' ? pilotIds.length : ids.length) * percent) / 100)} 题</b></div>
 ${
   graded
     ? field(
         '语义裁判 · 单独发送判分请求',
         select(
           'judgeAgent',
           [['', '选择独立裁判'], ...judges.map((a) => [a.id, agentTitle(a) + ' · ' + a.model])],
           judge?.id || ''
         )
       )
     : ''
 }
 ${needsJudge ? `<div class="notice warning tight">本批有模型检查。请选择独立的 OpenAI 兼容连接作裁判。也可在用例中停用模型检查，只用规则评分。</div>` : ''}
<div class="notice push warning">所选问题将发往 ${esc(agent ? new URL(agent.url).host : '未配置的接口')}。可能计费或产生真实操作，请用测试账号。${graded && judge ? '所选轮次的对话、指定业务明细、核验字段、已采集的工具调用与评分标准会发给 ' + esc(agentTitle(judge) + '（' + new URL(judge.url).host + '）') + '。' : ''}</div>
${checks.length ? `<div class="inset tight">业务核验 ${checks.length} 项。${checks.some((r) => r.origin === 'lookup' && r.path) && agent?.lookupURL ? '将向 ' + esc(new URL(agent.lookupURL).host) + ' 发起只读回查。' : ''}${checks.some((r) => !r.path) ? '部分核验未配置路径，将标为待核实。' : ''}缺少证据不能通过试跑。</div>` : ids.length ? '<div class="inset tight">本批未配置业务字段核验，工具调用不能证明写入成功。</div>' : ''}
 ${agent && !agent.ready ? '<div class="notice warning tight">' + keyStatus(agent) + '，请前往「Agent 接入」处理。</div>' : ''}
 ${paused.length ? `<div class="notice warning tight">${esc(paused.join('、'))} 全部判分项已停用。请移出本批或到用例库启用检查。</div>` : ''}
 ${blocked.length ? `<div class="notice warning tight">${blocked.length} 题不兼容 · ${esc(blocked.slice(0, 6).join('、'))}。${esc(mismatch(agent, planCase(blocked[0])))}。<div>${runOpt.suiteId ? link('使用当前题库', 'unfreeze') : link('移除不兼容题', 'dropUnsupported')}　${link('新建对话题', 'newPortable')}</div></div>` : ''}
 <div class="push">${paused.length ? btn('去用例库启用检查', 'nav', 'book', 'wide') : !agent?.ready || blocked.length || !ids.length || needsJudge ? btn(!ids.length ? '去选择用例' : '检查接入和题目', 'nav', !ids.length ? 'book' : 'agents', 'wide') : btn((mode === 'pilot' ? '开始试跑' : mode === 'auto' ? '试跑后自动全量' : '开始全量') + ' · 最多 ' + total + ' 次', 'start', '', 'primary wide', 'play')}</div>`
}
function runner() {
  const d = db.settings
  if (!db.agents.length)
    return head(
      '先接入一个 Agent',
      '配置接口后即可使用项目用例。',
      btn('接入 Agent', 'nav', 'agents', 'primary')
    )
  const startScope = '全部在用'
  runOpt = {
    agentId: selectedAgent,
    scope: startScope,
    ids: scopeIds(startScope),
    mode: 'auto',
    k: d.k,
    pilot: d.pilot,
    percent: d.percent,
    ...runOpt
  }
  const o = runOpt,
    cs = o.ids.map(planCase),
    tasks = distinct(cs.map((c) => c.task))
  return (
    head(
      '运行评测',
      '试跑与正式成绩分开保存。全量批次会重新独立执行每道题。',
      link('项目门禁', 'policy', '', 'gear') +
        link('版本管理', 'suites', '', 'layers') +
        btn('从用例库选择', 'nav', 'book', '', 'book')
    ) +
    `<section id="logPreview" class="card" hidden></section><div class="split consolePlan"><div class="stack"><section class="card stack">
 <div class="pair">${agentPicker('targetAgent', o.agentId)}${field('评测集版本', select('suitePick', [['', '当前题库 · 最新内容'], ...db.suites.map((s) => [s.id, suiteName(s) + ' · ' + s.size + ' 题'])], o.suiteId || ''))}</div>
 <div class="between">${link('管理接入', 'nav', 'agents', 'agents')}${o.suiteId ? pill('已冻结 · ' + frozenSet.digest.slice(0, 10), 'cold') + link('查看版本差异', 'viewSuite', o.suiteId) : '<small>冻结后可跨批复测并获得上线建议。</small>' + link('冻结评测集', 'freeze')}</div>
<div class="between scopeHint"><p>${esc(db.project.name)} · ${esc(db.project.environment)}　${o.suiteId ? '题面、判分项和顺序已锁定，可切换 Agent。' : '默认选取本项目在用且有启用判分项的用例。请核对连接和账号权限。'}</p>${o.suiteId ? '' : link('新建用例', 'newPortable', '', 'add')}</div>
 <div class="pair">${field('评测名称', input('runName', o.label, '如 对话改版 v1.3'))}${o.suiteId ? field('用例范围', input('frozenScope', cs.length + ' 题 · 锁定', '', 'text', 'disabled')) : field('用例范围', select('scope', scopeList(), o.scope))}</div>
 <details><summary>已选 ${cs.length} 题 · 试跑默认取前几题</summary><div class="pick">${cs.map((c) => `<div class="between"><span class="flex">${esc(c.id + ' · ' + c.title)} ${tag(c.status)}</span>${o.suiteId ? 'v' + c.version : link('置顶', 'first', c.id) + link('移除', 'remove', c.id)}</div>`).join('')}</div></details>
 <div class="pair">${field(
   '执行方式',
   select(
     'mode',
     [
       ['auto', '试跑通过后自动全量'],
       ['pilot', '只试跑'],
       ['full', '直接全量']
     ],
     o.mode
   )
 )}${field(
   '试跑题数',
   select(
     'pilot',
     [
       [1, '1 题'],
       [2, '2 题']
     ],
     o.pilot
   )
 )}</div>
 <div class="pair knobs">${dialField('k', '每题次数 k', o.k, 1, 20)}${dialField('percent', '抽查比例', o.percent, 0, 100)}</div><p class="smalltext">pass@k 指 k 次中至少过一次。必过级同时要求每次通过。异常单独标记，不计入通过次数。</p>
 </section><section class="card stack"><h2>记录本轮改动</h2>${area('change', o.change, 3, '这次改了什么？例如，增加缺失信息追问，修复了重复提交。')}<details><summary>各任务改动说明 · ${tasks.length} 项</summary><div class="stack">${tasks.map((t) => field(t, `<textarea rows="2" data-note="${esc(t)}">${esc(o.notes?.[t])}</textarea>`)).join('')}</div></details><small>报告会保留这些说明，并比对评测台代码指纹和用例检查变化。</small></section>
 </div><div><section class="card scope" id="estimate">${estimate()}</section></div></div>`
  )
}
const runSelect = () =>
  select(
    'viewId',
    db.runs.map((x) => [
      x.id,
      time(x.created) + ' · ' + agentTitle(x.agent) + ' · ' + x.label + '（' + x.kind + '）'
    ]),
    viewId,
    'flex'
  )
function resultBreakdown(r) {
  const score = r.score
  const names = new Map(r.cases.map((c) => [c.id, c.title]))
  const groups = ['业务未过', '裁判异常', '证据待核', '回查异常', '执行异常']
  return `<section class="card stack outcomeBreakdown"><div class="between"><h2>原始结果分类</h2>
    <small>按作答次数统计，展开查看原话与依据</small></div>
    ${distribution([score.count, ...groups.map((label) => r.rows.filter((row) => rowVerdict(row) === label).length)])}
    <div class="outcomeGrid"><div class="goodCount">通过 <b>${score.count}</b></div>
    ${groups
      .map((label) => {
        const hits = r.rows.filter((row) => rowVerdict(row) === label)
        const cls = hits.length ? (label === '业务未过' ? 'danger' : 'warn') : ''
        return hits.length
          ? `<details class="${cls}"><summary>${label} <b>${hits.length}</b></summary>
         ${hits.map((x) => link(names.get(x.id) + (r.k > 1 ? ' · 第' + x.n + '次' : ''), 'issueEvidence', [r.id, x.id, x.n].join('|'))).join('')}</details>`
          : `<div>${label} <b>0</b></div>`
      })
      .join('')}</div>
    <small>异常和证据不足保留在通过率分母，单独列为未决。质量诊断不改变主成绩。LLM 判分项共 ${score.semantic[1] + score.judgeFaults} 条，裁判异常 ${score.judgeFaults} 条，证据待核 ${score.judgePending} 条，自动重试 ${score.retries} 次。</small></section>`
}
function reportPage() {
  if (!rep) return head('暂无报告', '请先完成一批评测。', btn('开始评测', 'nav', 'play', 'primary'))
  const r = rep,
    s = r.score,
    c = r.comparison,
    old = r.baseline,
    paired = c.overall
  const options = [
    ['', '自动选择相近批次'],
    ['none', '不对比'],
    ...db.runs
      .filter((x) => x.created < r.created)
      .map((x) => [
        x.id,
        time(x.created) + ' · ' + agentTitle(x.agent) + ' · ' + x.label + '（' + x.kind + '）'
      ])
  ]
  const info = c.items.filter((x) => x.label === '题目或检查变更').map((x) => x.id)
  const details = c.items.map((x, i) => {
    const after = r.calibratedRows?.filter((row) => row.id === x.id)
    const cur = r.cases[i],
      issues = r.issues.filter((z) => z.id === cur.id)
    return `<tr><td class="title">${link(x.id + ' · ' + cur.title, 'evidence', x.id)}<small>${esc(x.task)} · ${esc(protocols[r.agent.type])} ${cur.version ? '· v' + cur.version : ''}</small></td><td class="nowrap">${rate(x.before)}</td><td class="nowrap"><b class="${x.now.failed ? 'danger' : x.now.pending || x.now.errors ? 'warn' : 'up'}">${rate(x.now)}</b>${after ? '<small>校准 ' + after.filter((row) => row.pass).length + ' / ' + after.length + '</small>' : ''}</td><td>${tag(x.label)}</td><td class="title">${issues.length ? issues.map((z) => `<div class="warn">${esc(z.code + ' · ' + z.category + ' · ' + z.title)}</div>`).join('') : esc(x.diff || cur.memo || '—')}</td><td class="nowrap">${link('原话与判分', 'evidence', x.id)}${link('补题', 'fromRep', x.id)}</td></tr>`
  })
  return (
    head(
      r.label,
      agentTitle(r.agent) + ' · ' + r.kind + '　' + s.size + ' 题 × ' + r.k + ' 次',
      link('过程日志', 'openLogs', viewId, 'logs') +
        link('问题与抽查', 'review', viewId, 'search') +
        `<a class="btn" href="/api/export?project=${encodeURIComponent(projectId)}&amp;id=${encodeURIComponent(viewId)}&amp;baseline=${encodeURIComponent(baseId)}">${icon('down')} 下载报告</a>` +
        (db.agents.some((a) => a.id !== r.agent.id) && r.cases.some(portable)
          ? btn('换 Agent 复测', 'compareAgent', viewId)
          : '') +
        btn('再次评测', 'again', viewId, 'primary', 'play')
    ) +
    `<div class="stack">
 <div class="reportControls">${field('当前批次', runSelect())}${field('参照批次', select('baseline', options, baseId))}
 <div class="tabs">${btn('门禁', 'reportJump', 'releaseSection', 'on')}${btn('任务变化', 'reportJump', 'taskChanges')}${btn('逐题结果', 'reportJump', 'caseResults')}${btn('本次改动', 'reportJump', 'runChanges')}</div></div>
 <div id="releaseSection" class="stack">${releaseCard(r)}</div>
 ${resultBreakdown(r)}
 <section class="card stack">
 <div class="between"><div><h2>${esc(r.label)}　${tag(r.kind)}</h2><p>被测 Agent　${esc(agentTitle(r.agent))} ${esc(r.agent.model)} ${r.judge ? ' · 裁判 ' + esc(r.judge.model) : ''}</p><small>${time(r.created)} · 北京时间 · ${r.evalId} · ${r.version ? '版本 ' + r.version : '导入历史批次'}</small></div><div class="row">${pill(!s.required ? '本批未设必过题' : s.required + ' 道必过题 · ' + (s.required - s.blocked.length - s.unresolved.length) + ' 道通过', !s.required ? '' : s.blocked.length || s.unresolved.length ? 'cold' : 'good')}
 ${s.blocked.length ? pill('业务未过 ' + s.blocked.length, 'red') : ''}${s.unresolved.length ? pill('必过题待复核 ' + s.unresolved.length, 'gold') : ''}</div></div>
 <div class="notice ${s.errors || s.pending || s.blocked.length ? 'warning' : ''}">${old ? `与 <b>${esc(agentTitle(old.agent) + ' · ' + old.label)}</b> 相比，执行通过率从 ${pct(old.score.rate)} 到 ${pct(s.rate)}。${paired.matched ? `其中 ${paired.matched} 道可比题变化 <b>${delta(paired.delta)}</b>。` : '题面、检查方式、次数不同或存在未决项，暂无可比题。'}` : '暂未选取可比批次。'} ${c.limited ? '历史数据按题面与检查名称比对，判分实现可能有变化。' : ''}
 ${info.length ? '已排除变更题 ' + info.join('、') + '。' : ''}${c.removed.length ? '本批未测 ' + c.removed.join('、') + '。' : ''}</div></section>
 ${metrics(r)}
 ${
   s.evidence
     ? `<section class="card stack"><div class="between"><h2>回复与业务核验</h2><small>逐条统计通过项 / 已记录项</small></div><div class="row">${[
         ['回复文字', s.textChecks],
         ['响应字段', s.responseChecks],
         ['只读回查', s.lookupChecks]
       ]
         .map(([t, nums]) =>
           pill(
             t + '　' + (nums[1] ? nums.join('/') : '未配置'),
             !nums[1] ? '' : nums[0] === nums[1] ? 'good' : 'gold'
           )
         )
         .join(
           ''
         )}</div><small>本批有 ${s.missing} 项缺少业务证据。仅回复正确无法证明写入成功。</small></section>`
     : '<div class="inset">本批没有业务核验证据，无法据此确认实际写入结果。</div>'
 }
 ${voteSummary(r.agreement)}
 <section class="card stack" id="runChanges"><div class="between"><h2>本次改动</h2><span class="dim">首轮通过 ${s.first}/${s.size}　规则 ${s.rule.join('/')}　模型 ${s.semantic.join('/')}</span></div><p class="prose">${esc(r.change || '未填写改动说明。')}</p>
 ${c.files ? `<details><summary>与参照批次相比，评测台有 ${c.files.length} 个文件变化</summary><small>只表明文件内容发生过变化，无法据此确定成绩变化原因。</small><div class="prose tight">${esc(c.files.join('\n') || '无变化')}</div></details>` : '<small>缺少可比的代码快照，无法自动识别变更文件。</small>'}
 </section>
 <section class="card flat" id="taskChanges"><div class="pad"><h2>任务变化</h2><small>两列成绩涵盖本次涉及的题，变化值只统计两批中题面、检查和运行次数一致的题。</small></div>
 ${table(['任务', '参照通过', '本次通过', '可比题', '可比变化', '改动与涉及用例'], c.tasks.map((t) => `<tr><td class="nowrap"><b>${esc(t.task)}</b></td><td class="nowrap">${rate(t.before)}</td><td class="nowrap">${rate(t.now)}　${pct(t.now.rate)}</td><td>${t.matched}</td><td class="nowrap">${delta(t.delta)}</td><td class="title">${esc(r.notes[t.task] || t.details || '')}<small>${t.items.join('、')}</small></td></tr>`).join(''))}</section>
 <section class="card flat" id="caseResults"><div class="pad between"><h2>逐题结果 · ${s.size} 题</h2><small>打开「原话与判分」可逐次评价模型裁判</small><div class="actions">${link('仅看问题', 'review', viewId)}${link('批量补充用例', 'extendAll', viewId, 'spark')}</div></div>${table(['用例', '参照', '本次原始', '变化', '问题或备注', '明细'], details.join(''))}</section>
<div class="inset">每次执行需满足全部启用的红线和成功必需项。质量诊断单列。响应字段反映接口返回值，写入结果请通过独立回查验证。待核实与异常计入执行总数，均不计通过。</div></div>`
  )
}
const reviewTabs = ['本批问题', '抽查回答', '历史问题', '历史回归题']
function issuesFor(r, prior) {
  return prior ? db.issues : r.issues.map((x) => ({ ...x, run: r.id }))
}
function issueTone(x) {
  return x.category.includes('异常') ? 'fault' : /证据不足|诊断|人工/.test(x.category) ? 'pending' : 'fail'
}
function issuePanel(x, r) {
  const row = x.run === r.id ? r.rows.find((row) => row.id === x.id && row.n === x.rounds[0]) : null
  const g = row?.grades.find((item) => item.code === x.code)
  const item = row && r.cases.find((c) => c.id === x.id)
  const state = issueTone(x)
  return `<div class="issuePanel ${state}">
  <div class="between"><div><small>${esc(x.id)}　/　${esc(x.task)}</small><h2>${esc(item?.title || x.title)}</h2></div>
  <div class="issueOrigin">${link(byId(x.run)?.label, 'report', x.run)}<small>涉及第 ${x.rounds.join('、')} 次</small></div></div>
  <div class="focusProbe">
    <div class="between"><b>${esc(x.code)}　/　${esc(x.category)}</b><small>${esc(x.title)}</small></div>
    ${g ? probeValues(g, pulse(state)) : ''}
    <div class="prose">${esc(x.reasons.join('\n'))}</div>
  </div>
  ${
    row
      ? `<div class="conversation"><small>用户原话</small><div class="prose">${esc(item?.question || '未记录')}</div>
  <small>第 ${row.n} 次回答</small><div class="prose">${esc(
    row.turns
      ?.map((t) => t.reply)
      .filter(Boolean)
      .join('\n') ||
      row.output ||
      '本次没有返回完整回答'
  )}</div></div>`
      : ''
  }
  <div class="between"><h3>处理建议</h3>${link('查看证据', 'issueEvidence', x.run + '|' + x.id + '|' + x.rounds[0], 'search')}</div>
  <p>${esc(x.fix)}</p>
  <div class="actions">${btn('标为错题', 'tagMistake', x.id, 'small')}${btn('按问题补题', 'issueVariant', x.run + '|' + x.id, 'small', 'spark')}${btn('复测', 'tryCase', x.id, 'primary', 'play')}</div></div>`
}
function issueBoard(filtered, r) {
  if (!filtered.length) return '<div class="card empty">未发现问题。可以进入“抽查回答”核对机器判断。</div>'
  const names = new Map(r.cases.map((c) => [c.id, c.title]))
  return `<div class="scope issueBoard">
 <div class="issueBank">${filtered
   .map(
     (
       x,
       i
     ) => `<button class="issueLine ${issueTone(x)}" aria-pressed="${i === 0}" data-do="inspectIssue" data-v="${i}">
   <span class="between"><span class="mono">${esc(x.id)} / ${esc(x.code)}</span><span>${esc(x.category)}</span></span>
   <b>${esc(x.run === r.id ? names.get(x.id) || x.title : x.title)}</b>
   <small>${esc(x.run === r.id ? x.title : byId(x.run)?.label)}</small>
 </button>`
   )
   .join('')}</div>
 <div id="issueInspector">${issuePanel(filtered[0], r)}</div></div>`
}
function reviewPage() {
  if (!rep) return head('问题与抽查', '还没有完成的评测。')
  const r = rep
  let body = ''
  if (incidentFilter === '抽查回答') {
    const sample = r.sample
    body = `<div class="card stack"><div class="between"><h2>已复核 ${r.reviewed} / ${sample.ids.length} 题</h2>
   <div class="row">${btn('10%', 'percent', 10, 'small')}${btn('20%', 'percent', 20, 'small')}${input('draw', sample.percent, '', 'number', 'class="narrow" min="0" max="100" aria-label="抽查比例"')} % ${btn('应用比例', 'applySample')}${btn('重新随机抽取', 'applySample', 'shuffle')}</div></div>
   <p>按题抽查，向上取整。每道题的 ${r.k} 次回答全部展示，包含自动判对的回答。调整比例会保留相同随机顺序，重新抽取不会删除已有复核。</p></div>
   <section class="card flat">${table(
     ['抽中用例', '机器判分', '已复核', '人工标注', ''],
     sample.ids
       .map((id) => {
         const item = r.cases.find((x) => x.id === id),
           a = r.rows.filter((x) => x.id === id)
         const reviewed = a.map((x) => r.reviews[id + '-' + x.n]).filter(Boolean)
         return `<tr><td class="title">${link(id + ' · ' + item.title, 'evidence', id)}</td><td>${a.filter((x) => x.pass).length} / ${a.length}</td><td>${reviewed.length} / ${a.length}</td><td>${
           distinct(reviewed.map((x) => x.verdict))
             .map((x) => pill(x, x === '一致' ? 'good' : 'gold'))
             .join(' ') || '—'
         }</td><td>${link('查看原话', 'evidence', id, 'right')}</td></tr>`
       })
       .join('')
   )}</section>`
  } else if (incidentFilter === '历史回归题') {
    const cases = db.cases.filter((c) => c.levels.includes('错题级') || c.group === '历史回归')
    body = `<div class="notice">可将需要长期回归的用例标记为错题级。人工漏检另建回归题，原有成绩保持原样。</div><section class="card flat">${table(
      ['用例', '来源与原问题', '最近实测', '管理'],
      cases
        .map((c) => {
          const runs = db.runs.filter((x) => x.ids.includes(c.id))
          const last = runs[0]
          return `<tr><td class="title">${link(c.id + ' · ' + c.title, 'edit', c.id)}<small>${esc(c.task)}</small></td><td class="title">${esc(c.source)}<small>${esc(c.memo || db.issues.find((x) => x.id === c.id)?.title || c.expected)}</small></td><td>${last ? link(last.label + (last.failed.includes(c.id) ? ' · 有记录' : ' · 无问题记录'), 'report', last.id) : '尚未在本台运行'}</td><td class="nowrap">${link('补题', 'variant', c.id)}${link('复测', 'tryCase', c.id)}</td></tr>`
        })
        .join('')
    )}</section>`
  } else {
    const prior = incidentFilter === '历史问题',
      all = issuesFor(r, prior)
    const cats = distinct(all.map((i) => i.category))
    if (!cats.includes(filter)) filter = '全部'
    const filtered = all.filter((x) => filter === '全部' || x.category === filter)
    const cases = distinct(filtered.map((x) => x.id))
    const seen = distinct(filtered.flatMap((x) => x.rounds.map((n) => x.run + ':' + x.id + ':' + n))).length
    body = `<section class="between issueFilter"><h2>${cases.length} 道题 · ${filtered.length} 项问题或观察 · 涉及 ${seen} 次回答</h2>
   <div class="actions">${select('issueFilter', ['全部', ...cats], filter)}${!prior && cases.length ? btn('按问题补题', 'extendIssues', '', '', 'spark') : ''}</div></section>
   ${issueBoard(filtered, r)}
   <div class="row">${cats.map((x) => pill(x + ' ' + all.filter((y) => y.category === x).length, 'cold')).join('')}</div>
   <small>逐项检查所有回答，同题同检查合并展示。人工标注和环境错误单独归类，保留原分。${prior ? '历史记录包含已修复的问题，点批次名查看当时原话。' : '还可以抽查已通过的题，补充漏判。'}</small>`
  }
  return (
    head(
      '问题与抽查',
      '逐条回看助手原话，找出判错、漏判和需要新题覆盖的情况。',
      (r.calibration?.queue.length ? btn('人工校准', 'queue') : '') +
        btn('本批报告', 'report', viewId, '', 'report')
    ) +
    `<div class="stack"><div class="row reviewTabs">${tabs(reviewTabs, incidentFilter, 'incident')}${runSelect()}</div>${body}</div>`
  )
}

function showEvidence(run, id, n) {
  const c = run.cases.find((x) => x.id === id),
    rows = run.rows.filter((x) => x.id === id)
  const row = rows.find((x) => x.n === Number(n)) || rows.find((x) => !run.reviews[id + '-' + x.n]) || rows[0]
  const previous = run.reviews[id + '-' + row.n]
  evidence = { run, id, n: row.n }
  const modelGrade = row.grades.find(
    (g) => /^M\d+$/.test(g.code) && !g.fault && (!row.error || row.partialGrade) && row.output
  )
  const lastVote = modelGrade && run.votes?.[[id, row.n, modelGrade.code].join('/')]
  const reviewerField = field(
    '评价与整题复核人',
    input('reviewer', lastVote?.reviewer || previous?.reviewer || sessionStorage['reviewName:' + projectId])
  )
  dialog(
    id + '　' + c.title,
    `<div class="row">${tag(run.kind)}${esc(run.label)} · ${esc(c.task)} · ${esc(agentTitle(run.agent))}</div>
 <small>执行序号 ${row.index + 1}　${esc(row.recordId || run.id)} ${row.recorded ? '　记录于 ' + new Date(row.recorded).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false }) + ' 北京时间' : ''}${run.judge?.model ? '　裁判 ' + esc(run.judge.model) : ''}</small>
 <div class="tabs">${rows.map((x) => btn('第 ' + x.n + ' 次 · ' + rowVerdict(x) + (run.reviews[id + '-' + x.n] ? ' ✓' : ''), 'turn', x.n, x.n === row.n ? 'on' : '')).join('')}</div>
 <details><summary>题目与验收依据 · ${esc(c.source)}</summary><p class="prose">${esc(c.question)}</p><div class="source tight">${esc(c.expected || c.memo)}</div>${checkLabels(c.checks)}</details>
 ${row.alert || row.note || row.why ? '<div class="notice warning">' + esc(row.alert || row.note || row.why) + '</div>' : ''}
 <div><div class="between"><h3>原始作答与操作</h3><small>用时 ${duration(row.ms)}</small></div><div class="prose transcript tight">${esc(row.output || '本次没有返回完整回答')}</div></div>
 ${row.turns?.length ? `<details><summary>逐轮请求和回答 · ${row.turns.length} 轮</summary>${row.turns.map((t, i) => `<div class="inset tight"><b>第 ${i + 1} 轮 · ${duration(t.ms)}</b><p class="prose">用户　${esc(t.query)}</p><p class="prose">回答　${esc(t.reply)}</p></div>`).join('')}</details>` : ''}
 ${toolTimeline(row)}
 ${run.calibratedRows ? '<div class="between"><b>校准后 · ' + rowVerdict(run.calibratedRows.find((x) => x.id === id && x.n === row.n)) + '</b>' + (run.calibration.queue.length ? link('校准队列', 'rowQueue', queueTab || '') : '') + '</div>' : ''}
 ${modelGrade ? reviewerField : ''}
 ${verdicts(run, c, row)}
 ${
   run.liveOnly
     ? ''
     : `<div class="pair">${field('整题人工结论', select('verdict', ['一致', '漏判', '误判', '待核实'], previous?.verdict))}${modelGrade ? '' : reviewerField}</div>
 ${field('复核依据 · 与机器意见不同时请说明原因', area('reviewNote', previous?.note, 3))}`
 }`,
    run.liveOnly
      ? btn('关闭', 'close')
      : '<span class="dim">整题复核单独保存，原始成绩不变</span>' +
          btn('保存复核', 'saveReview', '', 'primary', 'check')
  )
}
function settings() {
  const s = db.settings
  dialog(
    '评测设置',
    field('工作区名称', input('company', s.name)) +
      `<div class="tri">${field('默认试跑题数', select('pilotDefault', [1, 2], s.pilot))}${field('默认每题次数', input('kDefault', s.k, '', 'number'))}${field('默认抽查比例 %', input('sampleDefault', s.percent, '', 'number'))}</div>
 <div class="inset">仅本机可访问。配置仅作用于当前项目。每批单独选择模型裁判，建议使用测试环境。</div>`,
    btn('项目上线门禁', 'policy', '', '', 'gear') + btn('保存设置', 'settingsSave', '', 'primary')
  )
}
async function openDocument(revision) {
  const data = await api('document', { revision })
  docName = data.name
  docText = data.text
  autoPilot = 0
  docAI = false
  if ($('#prdText')) {
    $('#prdText').value = docText
    $('#docName').value = docName
    $('#ai').checked = false
    $('#afterDesign').value = '0'
  }
  await prepare(data, true)
}
async function commitDesign(d, indices) {
  const links = [d.nodes, ...d.flows.map((f) => f.nodes)].map((ns) => ns.map((n) => n.links))
  const result = await api('saveDesign', { draft: d.draft, items: d.items, selected: indices, links })
  await refresh()
  return result.ids
}
async function prepare(data, showProject = false) {
  chartIndex = data.flows?.length ? 0 : -1
  expanded = showProject && chartIndex !== -1
  chartScale = 'width'
  nodeFocus = 0
  gapOnly = false
  data.nodes ??= data.items.map((c, i) => ({
    task: c.task,
    title: c.title,
    links: [i],
    evidence: c.evidence,
    branch: c.branch
  }))
  for (const item of data.items) {
    const current = item.existing && currentCase(item.existing)
    if (current) Object.assign(item, current)
  }
  draftData = data
  chosen = new Set(data.selected ?? data.items.map((_, i) => i))
  await go('doc')
  $('#designOutput').scrollIntoView({ block: 'start' })
}
async function suggest(ids, run = '') {
  if (!ids.length) throw Error('请选择需要补题的用例')
  await prepare(await api('suggest', { ids, run }))
}
async function saveItems(items) {
  const result = await api('save', { items })
  await refresh()
  for (const c of draftData?.items || []) {
    const current = c.existing && currentCase(c.existing)
    if (current) Object.assign(c, current)
  }
  modal.close()
  return result
}
function updateSelection() {
  if ($('#bookRows')) $('#bookRows').innerHTML = bookRows()
}
function findAgent(id) {
  return db.agents.find((a) => a.id === id)
}
function canSend(c, a) {
  return !mismatch(a, c)
}
function agentPicker(id, current) {
  const list = db.agents.map((a) => [
    a.id,
    agentTitle(a) + ' · ' + protocols[a.type] + (a.ready ? '' : ' · ' + keyStatus(a))
  ])
  if (!findAgent(current)) list.unshift([current, '请先选择可用的 Agent'])
  return field('被测 Agent', select(id, list, current))
}
function openAgent(a = { type: 'http' }) {
  agentDraft = a
  dialog(
    a.id ? '编辑与测试连接' : '接入 Agent',
    agentForm(a, db.keychainAvailable),
    btn('取消', 'close') + btn('保存连接', 'agentSave', '', 'primary', 'check')
  )
  previewAddress()
  keyOptions()
}
function keyOptions() {
  const saved = findAgent(agentDraft.id)
  const main = value('agentAuth') !== 'none'
  const lookup = value('lookupAuth') === 'bearer'
  const needsKey = main || lookup
  $('#tokenField').hidden = !main
  $('#lookupTokenField').hidden = !lookup
  $('#keyOptions').hidden = !needsKey && !saved?.remember
  if ($('#rememberChoice')) $('#rememberChoice').hidden = !needsKey
  const hint = $('#keyHint')
  if (!db.keychainAvailable) {
    hint.textContent = saved?.remember
      ? '无法访问已保存的密钥，请在原 Mac 上检查钥匙串。'
      : '本机钥匙串不可用，密钥仅在本次服务运行期间有效。'
  } else if (!needsKey) hint.textContent = '保存后将从钥匙串移除此连接的密钥。'
  else if ($('#rememberKey').checked) {
    const what = lookup ? (main ? '主密钥和独立回查密钥' : '独立回查密钥') : '密钥'
    hint.textContent = '保存连接后，下次打开项目会自动读取' + what + '。测试连接不会保存密钥。'
  } else {
    hint.textContent =
      (saved?.remember ? '保存后将从钥匙串移除此连接的密钥。' : '') + '仅本次使用，重启后需重新填写。'
  }
  let target
  try {
    target = address(value('agentType'), value('agentURL'))
  } catch {
    // An incomplete address never qualifies for reusing a credential.
  }
  const same =
    saved?.ready &&
    saved.url === target &&
    saved.auth === value('agentAuth') &&
    saved.type === value('agentType')
  const sameLookup =
    saved?.ready && saved.lookupAuth === 'bearer' && saved.lookupURL === value('lookupURL').trim()
  const reuse = saved?.remember ? '已存入钥匙串，留空沿用' : '留空沿用本次密钥'
  $('#agentToken').placeholder = same ? reuse : '请输入 API Key'
  $('#lookupToken').placeholder = sameLookup ? reuse : '请输入只读密钥'
}
function previewAddress() {
  const el = $('#addressPreview')
  if (!el) return
  try {
    el.textContent = value('agentURL') ? '请求将发往 ' + address(value('agentType'), value('agentURL')) : ''
  } catch (e) {
    el.textContent = e.message
  }
}
function agentPayload() {
  return {
    id: agentDraft.id,
    revision: agentDraft.revision,
    type: value('agentType'),
    name: value('agentName'),
    url: value('agentURL'),
    auth: value('agentAuth'),
    token: value('agentToken'),
    remember: $('#rememberKey')?.checked === true,
    model: value('agentModel'),
    body: value('agentBody'),
    inputs: value('agentInputs'),
    variable: value('agentVar'),
    path: value('agentPath'),
    text: !!$('#plainText')?.checked,
    sessionPath: value('agentSession'),
    query: value('agentQuery'),
    tracePath: value('tracePath'),
    lookupURL: value('lookupURL'),
    lookupIdPath: value('lookupIdPath'),
    lookupAuth: value('lookupAuth'),
    lookupToken: value('lookupToken')
  }
}
function currentChart() {
  return draftData?.flows?.[chartIndex]
}
function activeNodes() {
  return currentChart()?.nodes || draftData.nodes
}
function drawMap() {
  const chart = currentChart()
  return (
    toolbar(draftData, chartIndex) +
    (chart
      ? diagram(draftData, chart, chosen, nodeFocus, gapOnly, db.cases, expanded, db.runs)
      : flowMap(draftData, chosen, nodeFocus, gapOnly, db.cases))
  )
}
function syncLinks(node) {
  const candidates = currentChart() ? draftData.nodes : (draftData.flows || []).flatMap((f) => f.nodes)
  const peers = candidates.filter((n) => n.task === node.task && n.title === node.title)
  if (
    peers.length === 1 &&
    activeNodes().filter((n) => n.title === node.title && n.task === node.task).length === 1
  )
    Object.assign(peers[0], { links: [...node.links], linkReasons: { ...node.linkReasons } })
}
function redrawFlow(center = false) {
  const old = $('.flowCanvas'),
    scroll = old ? [old.scrollLeft, old.scrollTop] : [0, 0]
  const box = $('#flowMap')
  box.classList.toggle('expanded', expanded)
  box.innerHTML = drawMap()
  resizeChart(chartScale, center ? nodeFocus : null)
  if (!center) $('.flowCanvas')?.scrollTo(...scroll)
  $('#picked').textContent = '已选 ' + chosen.size + ' 题'
}
function jumpStage(index) {
  nodeFocus = Number(index)
  gapOnly = false
  redrawFlow(true)
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && expanded && !modal.open) {
    expanded = false
    redrawFlow(true)
  }
  if (e.target.matches('.stage') && ['Enter', ' '].includes(e.key)) {
    e.preventDefault()
    jumpStage(e.target.dataset.v)
    $('.stage[aria-pressed=true]')?.focus({ preventScroll: true })
  }
})
window.addEventListener('resize', () => {
  if (typeof chartScale === 'string' && $('#processSvg')) resizeChart(chartScale, nodeFocus)
})
function portableDraft() {
  return {
    kind: 'custom',
    status: '草稿',
    role: '',
    levels: ['挑战级'],
    checks: [{ type: 'include', turn: 0 }]
  }
}
function batches() {
  const list = [...db.runs, ...db.unfinished, db.current].filter(Boolean)
  return [...new Map(list.map((r) => [r.id, r])).values()].sort((a, b) => b.created.localeCompare(a.created))
}
function logsPage() {
  const list = batches()
  const start = btn('运行评测', 'nav', 'play', '', 'play')
  return list.length
    ? `<section class="logConsole">
      <div class="between"><div class="row"><h1>过程日志</h1>
      ${select(
        'logBatch',
        list.map((r) => [r.id, [time(r.created), agentTitle(r.agent), r.label, r.kind].join(' · ')]),
        logId,
        'batchSelect'
      )}</div>${start}</div>
    <div id="logBoard">正在读取执行记录…</div></section>`
    : head('过程日志', '暂时没有执行记录。', start)
}
async function refreshLog() {
  const seq = ++logRequest
  const data = await api('log?id=' + encodeURIComponent(logId))
  if (page !== 'logs' || seq !== logRequest || logId !== data.id) return
  const same = logData?.id === data.id && $('#logQuery')
  const unchanged =
    same &&
    data.status === logData.status &&
    data.rows.length === logData.rows.length &&
    data.evalId === logData.evalId &&
    JSON.stringify(data.agreement) === JSON.stringify(logData.agreement)
  logData = data
  if (unchanged) return
  const focused = same && document.activeElement === same
  const pos = focused ? [same.selectionStart, same.selectionEnd] : []
  replaceLog($('#logBoard'), logView(logData, logFilter, logQuery))
  if (focused) {
    $('#logQuery').focus({ preventScroll: true })
    $('#logQuery').setSelectionRange(...pos)
  }
}
function markSignal(el) {
  const board = el.closest('.traces')
  board.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed', 'false')
  const previous = board.querySelector('.chosenAxis')
  if (previous) previous.className = 'axis'
  el.setAttribute('aria-pressed', 'true')
  board.querySelectorAll('th')[el.parentElement.cellIndex].className = 'axis chosenAxis ' + el.dataset.state
  return board.nextElementSibling
}
// A completed execution is immutable. Keep its open evidence and scroll position during polling.
function replaceLog(host, html) {
  const old = host.querySelector('.traces')
  const selected = old?.querySelector('.traceCell[aria-pressed=true]')
  const readout = host.querySelector('.readout')
  const x = old?.scrollLeft,
    y = old?.scrollTop
  host.innerHTML = html
  const board = host.querySelector('.traces')
  if (!old || !board) return
  board.scrollTo(x, y)
  if (!selected) return
  const next = Array.from(board.querySelectorAll('.traceCell')).find(
    (b) => b.dataset.v === selected.dataset.v
  )
  if (!next) return
  if (readout?.querySelector('.probe')) markSignal(next).replaceWith(readout)
  else next.click()
}
async function previewLog(current) {
  const host = $('#logPreview')
  if (!host) return
  host.hidden = false
  const show = `<div class="between"><h2>正在评测 · ${esc(agentTitle(current.agent))}</h2>${link('全部过程日志', 'openLogs', current.id, 'logs')}</div>`
  if (!host.innerHTML) host.innerHTML = show + '<p>正在等待第一条完整结果…</p>'
  const data = await api('log?id=' + encodeURIComponent(current.id))
  if (db.current?.id !== current.id) return
  replaceLog(
    host,
    show +
      (data.rows.length
        ? logRows({ ...data, rows: data.rows.slice(-3).reverse() }, '全部', '')
        : '<p>正在等待第一条完整结果…</p>')
  )
}
async function syncLogs(current) {
  if (page === 'play' && current?.status === '运行中') return previewLog(current)
  if (page === 'play' && $('#logPreview')) $('#logPreview').hidden = true
  if (page !== 'logs') return
  if (current && followLog && current.id !== logId) {
    await refresh()
    logId = current.id
    history.replaceState(null, '', '#logs/' + encodeURIComponent(logId))
  }
  if (
    !$('#logBatch') ||
    value('logBatch') !== logId ||
    !batches().every((x) => Array.from($('#logBatch').options).some((o) => o.value === x.id))
  ) {
    $('#page').innerHTML = logsPage()
  }
  if (logId) await refreshLog()
}
async function viewSuite(id, before) {
  inspectedSet = await api('suite', { id, before })
  dialog(
    suiteName(inspectedSet),
    suiteDetails(inspectedSet, db, checkLabels),
    btn('全部版本', 'suites') + btn('使用此版', 'useSuite', id, 'primary', 'play')
  )
}
async function chooseSuite(id, reset = false) {
  frozenSet = await api('suite', { id })
  runOpt = {
    ...(reset ? { agentId: selectedAgent } : runOpt),
    suiteId: id,
    ids: frozenSet.cases.map((c) => c.id),
    scope: '自选用例'
  }
}
function resetSuite() {
  runOpt.suiteId = ''
  runOpt.scope = '全部在用'
  runOpt.ids = scopeIds(runOpt.scope)
}
function focusGrade(code) {
  const card = document.querySelector('[data-verdict="' + code + '"]')
  if (card?.querySelector('.correction')) card.querySelector('.correction').open = true
  card?.scrollIntoView({ block: 'center' })
}
async function click(el) {
  const a = el.dataset.do,
    v = el.dataset.v
  switch (a) {
    case 'adjust':
      return adjustDial(v)
    case 'policy':
      if (page === 'play') readPlan()
      return dialog('项目上线门禁', gateForm(db.policy), btn('保存门禁', 'savePolicy', '', 'primary'))
    case 'savePolicy':
      db.policy = await api('policy', readPolicy())
      modal.close()
      if (page === 'play' && $('#estimate')) $('#estimate').innerHTML = estimate()
      return toast('已保存，后续批次按新门禁判定')
    case 'suites':
      if (page === 'play') readPlan()
      return dialog('评测集版本', suiteList(db))
    case 'viewSuite':
      if (page === 'play') readPlan()
      return viewSuite(v)
    case 'freeze': {
      if (page === 'play') readPlan()
      freezeSelection = page === 'book' ? [...selected] : [...runOpt.ids]
      if (!freezeSelection.length) throw Error('请先选中要冻结的用例')
      return dialog(
        '冻结评测集',
        freezeForm(db, freezeSelection),
        btn('冻结并使用', 'saveFreeze', '', 'primary', 'layers')
      )
    }
    case 'saveFreeze': {
      const item = await api('freeze', {
        ids: freezeSelection,
        name: value('freezeName'),
        note: value('freezeNote'),
        versions: freezeSelection.map((id) => currentCase(id).version)
      })
      await refresh()
      await chooseSuite(item.id, page !== 'play')
      await go(db.agents.length ? 'play' : 'book', '', true)
      if (!db.agents.length) await viewSuite(item.id)
      return toast('已冻结 ' + suiteName(item))
    }
    case 'useSuite':
      await chooseSuite(v, page !== 'play')
      return go('play')
    case 'unfreeze':
      readPlan()
      resetSuite()
      return go('play', '', true)
    case 'rowQueue':
    case 'queue':
      if (a === 'rowQueue' && evidence.run.id !== rep?.id) await go('report', evidence.run.id)
      queueTab = v || '优先处理'
      return dialog('人工校准', queueView(rep, queueTab))
    case 'inspectGrade': {
      const [id, n, code] = v.split('/')
      showEvidence(rep, id, n)
      focusGrade(code)
      return
    }
    case 'calibrate': {
      const { run, id, n } = evidence
      const [code, action] = v.split('|')
      const reviewer = value('operator' + code),
        note = value('reason' + code)
      const previous = run.calibration.corrections[[id, n, code].join('/')]?.id
      await api('calibrate', { id: run.id, caseId: id, n, code, action, reviewer, note, previous })
      sessionStorage['reviewName:' + projectId] = reviewer
      await go('report', run.id, true)
      showEvidence(rep, id, n)
      focusGrade(code)
      return toast('已重算校准成绩及上线建议，原始记录保留')
    }
    case 'exportSet':
      if (!selected.size) throw Error('请先勾选要导出的题目')
      return dialog(
        '导出 ' + selected.size + ' 道题',
        '<p>文件包含用例名称、任务、角色、级别、问答与判分规则。请检查敏感内容后再分享。连接与历史成绩留在当前项目。</p>',
        btn('下载 JSON', 'downloadSet', '', 'primary')
      )
    case 'downloadSet':
      downloadCases([...selected].map(currentCase))
      modal.close()
      return
    case 'importSet':
      $('#caseFile').value = ''
      $('#caseFile').click()
      return
    case 'saveSet': {
      const saved = await saveItems(incoming)
      incoming = []
      selected = new Set(saved.map((x) => x.id))
      runOpt = {}
      await go('book')
      return toast('已导入 ' + saved.filter((x) => !x.existing).length + ' 道草稿，重复题保留已有版本')
    }
    case 'createProject': {
      const p = await api('projects', profileData())
      location.assign('/?project=' + encodeURIComponent(p.id))
      return
    }
    case 'switchProject':
      location.assign('/')
      return
    case 'projectEdit':
      return dialog('产品设置', profileFields(db.project), btn('保存', 'updateProject', '', 'primary'))
    case 'updateProject':
      await api('profile', profileData())
      await refresh()
      await go(page, '', true)
      return toast('已更新项目')

    case 'agentPreset':
      return openAgent({ type: v })
    case 'inspectAgent': {
      inspectedAgent = v
      const bankScroll = $('.bank').scrollTop
      $('#page').innerHTML = agentList(db, inspectedAgent)
      $('.bank').scrollTop = bankScroll
      $('.agentRow[aria-pressed="true"]')?.focus({ preventScroll: true })
      return
    }
    case 'agentEdit':
      return openAgent(v ? findAgent(v) : undefined)
    case 'agentProbe': {
      const result = $('#probeResult')
      result.hidden = false
      result.textContent = '正在发送测试消息…'
      try {
        const data = await api('agentProbe', agentPayload())
        result.textContent = '收到回答 · ' + duration(data.ms) + '\n' + data.answer
      } catch (err) {
        result.textContent = '测试失败 · ' + err.message
      }
      return
    }
    case 'agentSave': {
      const data = await api('agentSave', agentPayload())
      inspectedAgent = data.id
      selectedAgent = data.id
      runOpt = {}
      await refresh()
      await go('agents')
      return toast('已保存连接 · ' + keyStatus(findAgent(data.id)))
    }
    case 'agentRetry': {
      const result = await api('agentRetry', { id: v })
      await refresh()
      await go('agents')
      return toast(result.ok ? '已从钥匙串读取密钥' : keyStatus(findAgent(v)), !result.ok)
    }
    case 'agentDelete':
      return dialog(
        '移除连接',
        `<p>移除「${esc(findAgent(v).name)}」的本机配置${findAgent(v).remember ? '及钥匙串中的密钥' : '和本次密钥'}？历史报告与原始得分会保留。</p>`,
        btn('取消', 'close') + btn('确认移除', 'agentRemove', v, 'danger')
      )
    case 'agentRemove':
      await api('agentRemove', { id: v })
      if (runOpt.agentId === v) runOpt = {}
      await refresh()
      return go('agents')
    case 'agentRun':
      selectedAgent = v
      runOpt = { agentId: v, mode: 'pilot' }
      return go('play')
    case 'newPortable':
      return edit(portableDraft())
    case 'dropUnsupported':
      readPlan()
      runOpt.ids = runOpt.ids.filter((id) => canSend(currentCase(id), findAgent(runOpt.agentId)))
      runOpt.scope = '自选用例'
      return go('play', '', true)
    case 'openDocument':
      return openDocument(v)
    case 'flowExample':
      $('#docName').value = '售后服务 · 流程示例'
      $('#prdText').value =
        '## 售后服务\n流程：提交申请 → 核验订单 → 通知结果\n操作：提交申请\n预期：必须包含「订单号」\n操作：通知结果\n预期：必须包含「处理进度」'
      $('#ai').checked = false
      $('#afterDesign').value = '0'
      $('#limit').value = 20
      captureDoc()
      return $('[data-do="generate"]').click()
    case 'changeFlow':
      chartIndex = Number(v)
      if (chartIndex === -1) expanded = false
      chartScale = expanded && chartScale === 'all' ? 'all' : 'width'
      return jumpStage(0)
    case 'magnify':
      chartScale = resizeChart((parseInt($('#diagramPercent').textContent, 10) * Number(v)) / 100)
      return
    case 'fitDiagram':
      chartScale = v
      return resizeChart(v, v === 'native' ? nodeFocus : null)
    case 'expandDiagram':
      expanded = !expanded
      redrawFlow(true)
      if (!expanded) $('#flowMap').scrollIntoView({ block: 'start' })
      return
    case 'exportDiagram':
      return saveChart(currentChart().name)
    case 'jumpStage':
      return jumpStage(v)
    case 'focusNode':
      nodeFocus = Number(v)
      if (gapOnly && linkedChecks(draftData, activeNodes()[nodeFocus], chosen).length) gapOnly = false
      return redrawFlow()
    case 'gapFilter':
      gapOnly = v === '只看缺口'
      if (gapOnly) nodeFocus = activeNodes().findIndex((n) => !linkedChecks(draftData, n, chosen).length)
      else if (nodeFocus < 0) nodeFocus = 0
      return redrawFlow(true)
    case 'toggleNode':
      return $('input[data-choose="' + Number(v) + '"]').click()
    case 'bindNode': {
      const i = Number(value('nodeLink'))
      const node = activeNodes()[Number(v)]
      if (!node.links.includes(i)) node.links.push(i)
      ;(node.linkReasons ??= {})[i] = '手动关联'
      syncLinks(node)
      chosen.add(i)
      $('input[data-choose="' + i + '"]').checked = true
      return redrawFlow()
    }
    case 'unbindNode': {
      const [index, k] = v.split('|').map(Number)
      const node = activeNodes()[index]
      node.links = node.links.filter((i) => i !== k)
      if (node.refs) delete node.refs[k]
      if (node.linkReasons) delete node.linkReasons[k]
      syncLinks(node)
      return redrawFlow()
    }
    case 'linkExisting': {
      const c = currentCase(value('nodeCase'))
      if (!c || c.status === '已归档') throw Error('请先选择可用的用例')
      const i = draftData.items.length
      draftData.items.push({ ...c, existing: c.id })
      activeNodes()[Number(v)].links.push(i)
      syncLinks(activeNodes()[Number(v)])
      chosen.add(i)
      return go('doc', '', true)
    }
    case 'addNodeCase': {
      const node = activeNodes()[Number(v)]
      return edit(
        {
          ...portableDraft(),
          task: node.task,
          title: node.title,
          source: draftData.name,
          evidence: node.evidence,
          path: node.path,
          branch: node.branch
        },
        draftData.items.length,
        Number(v)
      )
    }
    case 'openLogs':
      followLog = db.current?.id === v
      return go('logs', v)
    case 'logFilter':
      logFilter = v
      $('#logBoard').innerHTML = logView(logData, logFilter, logQuery)
      return
    case 'stepSignal': {
      const cells = Array.from(el.closest('.readout').previousElementSibling.querySelectorAll('.traceCell'))
      const current = cells.findIndex((cell) => cell.getAttribute('aria-pressed') === 'true')
      const next = cells[(current + Number(v) + cells.length) % cells.length]
      next?.scrollIntoView({ block: 'nearest', inline: 'center' })
      return next?.click()
    }
    case 'signal': {
      const [run, id, n, code] = v.split('|')
      const readout = markSignal(el)
      readout.textContent = '正在读取判分依据…'
      try {
        const data = await api(
          'log?id=' + encodeURIComponent(run) + '&case=' + encodeURIComponent(id) + '&n=' + Number(n)
        )
        if (el.isConnected && el.getAttribute('aria-pressed') === 'true') {
          readout.innerHTML = signalDetail(data, id, n, code, el.dataset.state)
        }
      } catch (err) {
        if (el.getAttribute('aria-pressed') === 'true') readout.textContent = err.message
        throw err
      }
      return
    }
    case 'logEntry': {
      const [run, id, n] = v.split('|')
      const data = await api(
        'log?id=' + encodeURIComponent(run) + '&case=' + encodeURIComponent(id) + '&n=' + Number(n)
      )
      return showEvidence(data, id, n)
    }
    case 'vote': {
      const { run, id, n } = evidence
      const [code, vote] = v.split('|')
      const box = el.closest('.voteBox')
      if (box.ariaBusy === 'true') return
      box.ariaBusy = 'true'
      const reviewer = value('reviewer')
      let result
      try {
        result = await api('vote', {
          id: run.id,
          caseId: id,
          n,
          code,
          vote,
          reviewer,
          note: box.querySelector('.judgmentNote')?.value || ''
        })
      } finally {
        box.ariaBusy = 'false'
      }
      sessionStorage['reviewName:' + projectId] = reviewer
      run.votes ??= {}
      if (result.entry) run.votes[result.key] = result.entry
      else delete run.votes[result.key]
      run.agreement = result.agreement
      if (rep?.id === run.id && rep.calibration) {
        rep.votes = run.votes
        rep.agreement = result.agreement
        prioritize(rep.calibration.queue, rep.votes)
      }
      const row = run.rows.find((r) => r.id === id && r.n === n)
      box.outerHTML = voteControls(
        run,
        row,
        row.grades.find((g) => g.code === code)
      )
      if (page === 'logs' && logId === run.id) await refreshLog()
      if (page === 'play' && db.current?.id === run.id) await previewLog(db.current)
      if (page === 'report' && viewId === run.id && $('.voteSummary'))
        $('.voteSummary').outerHTML = voteSummary(run.agreement)
      return toast(vote === 'clear' ? '已撤销评价' : '已记录评价，原始判分保留')
    }
    case 'overview':
      return go('home')
    case 'nav':
      if (v === 'logs') followLog = true
      if (v === 'play' && page === 'home') runOpt = {}
      return go(v)
    case 'report':
      return go('report', v)
    case 'review':
      incidentFilter = '本批问题'
      return go('search', v)
    case 'sampleTab':
      await go('search', v)
      incidentFilter = '抽查回答'
      return go('search', v)
    case 'close':
      return modal.close()
    case 'goToSection':
      document.getElementById(v)?.scrollIntoView({ block: 'start' })
      return
    case 'reportJump':
      for (const b of $('[data-do=reportJump]')) b.classList.toggle('on', b === el)
      document.getElementById(v)?.scrollIntoView({ block: 'start' })
      return
    case 'plotPoint':
      $('#page').innerHTML = home(Number(v))
      $('#overview [aria-pressed="true"]')?.focus({ preventScroll: true })
      return
    case 'historyTab':
      tab = v
      return go('home', '', true)
    case 'inspectIssue': {
      const all = issuesFor(rep, incidentFilter === '历史问题')
      const x = all.filter((item) => filter === '全部' || item.category === filter)[Number(v)]
      $('.issueLine[aria-pressed=true]').setAttribute('aria-pressed', 'false')
      el.setAttribute('aria-pressed', 'true')
      const inspector = $('#issueInspector')
      inspector.innerHTML = issuePanel(x, rep)
      if (x.run !== rep.id) {
        const info = await api('report?id=' + encodeURIComponent(x.run))
        if (inspector.isConnected && el.getAttribute('aria-pressed') === 'true')
          inspector.innerHTML = issuePanel(x, info)
      }
      return
    }
    case 'incident':
      incidentFilter = v
      filter = '全部'
      return go('search', '', true)
    case 'settings':
      return settings()
    case 'settingsSave':
      await api('settings', {
        name: value('company'),
        k: value('kDefault'),
        percent: value('sampleDefault'),
        pilot: value('pilotDefault')
      })
      runOpt = {}
      await refresh()
      await go(page, '', true)
      return toast('已更新本机设置')
    case 'file':
      return $('#file').click()
    case 'generate': {
      captureDoc()
      el.textContent = docAI ? '模型正在拆解…' : '正在拆解…'
      try {
        const pilot = autoPilot,
          agent = findAgent(selectedAgent)
        const result = await api('design', {
          text: docText,
          name: docName,
          limit: Number(docLimit),
          ai: docAI,
          modelId: designModel,
          modelRevision: findAgent(designModel)?.revision,
          redesign: $('#redesign').checked
        })
        if (page !== 'doc' || !el.isConnected) return
        $('#afterDesign').value = '0'
        await prepare(result)
        if (pilot) {
          const trial = [...chosen].slice(0, pilot),
            items = trial.map((i) => result.items[i])
          if (items.some((c) => liveChecks(c).some((r) => r.type === 'field' && !r.path)))
            return toast('前几题需要补充业务字段，已暂停自动试跑', true)
          if (
            !items.length ||
            !agent?.ready ||
            items.some((c) => !canSend(c.existing ? currentCase(c.existing) : c, agent))
          )
            return toast('请检查所选连接、题目和覆盖缺口，未自动试跑。', true)
          if (
            db.judge === '未配置' &&
            items.some((c) => liveChecks(c).some((rule) => rule.type === 'semantic'))
          )
            return toast('存在模型检查，请入库并在运行评测中选择语义裁判。', true)
          if (items.some((x) => x.warning)) return toast('检测到模型补充的内容，请核实后再试跑。', true)
          const ids = (await commitDesign(result, [...chosen])).slice(0, pilot)
          await prepare(await api('document', { revision: result.revision }))
          const run = await api('run', {
            ids,
            agentId: agent.id,
            agentRevision: agent.revision,
            mode: 'pilot',
            pilot,
            k: 1,
            percent: 100,
            label: result.name + ' · 设计试跑',
            change: '设计完成后自动验证前 ' + ids.length + ' 题。'
          })
          db.current = run
          activeId = run.id
          live()
          toast('已启动试跑。其余草稿可以继续编辑。')
        }
      } finally {
        el.textContent = '拆解并设计'
      }
      return
    }
    case 'reveal':
      if (expanded) {
        expanded = false
        redrawFlow()
      }
      $('#proposal-' + v).scrollIntoView({ behavior: 'smooth', block: 'center' })
      return
    case 'chooseGroup':
      chosen = new Set(draftData.items.flatMap((c, i) => (c.task === v ? [i] : [])))
      return go('doc', '', true)
    case 'chooseAll':
    case 'chooseNone':
      chosen = new Set(a === 'chooseAll' ? draftData.items.map((_, i) => i) : [])
      return go('doc', '', true)
    case 'saveDraft': {
      if (!chosen.size && (!draftData.draft || v === 'try')) throw Error('请选择用例')
      let ids
      if (draftData.draft) ids = await commitDesign(draftData, [...chosen])
      else {
        const items = [...chosen].map((i) => draftData.items[i]),
          fresh = items.filter((c) => !c.existing)
        const saved = fresh.length ? await saveItems(fresh) : []
        ids = distinct(items.map((c) => c.existing || saved.shift().id))
      }
      selected = new Set(ids)
      draftData = null
      chosen.clear()
      if (v === 'try') await configure(ids, 'pilot')
      else {
        level = '全部级别'
        status = '全部状态'
        query = ''
        task = '全部任务'
        group = '全部来源'
        await go('book')
      }
      return toast('已关联 ' + ids.length + ' 题，重复题已合并')
    }
    case 'level':
      level = level === v ? '全部级别' : v
      return go('book', '', true)
    case 'reset':
      level = '全部级别'
      status = '全部状态'
      query = ''
      task = '全部任务'
      group = '全部来源'
      return go('book', '', true)
    case 'pickAll':
      for (const c of filterCases()) selected.add(c.id)
      return updateSelection()
    case 'unselect':
      selected.clear()
      return updateSelection()
    case 'bulk':
      return bulk()
    case 'bulkSave': {
      const owner = value('newOwner'),
        tag = value('newLevel'),
        status = value('newStatus')
      const items = [...selected].map(currentCase).map((c) => ({
        ...c,
        owner: owner || c.owner,
        levels: tag === '保持原样' ? c.levels : distinct([...c.levels, tag]),
        status: status === '保持原样' ? c.status : status
      }))
      await saveItems(items)
      await go(page, '', true)
      return toast('已维护 ' + items.length + ' 题')
    }
    case 'new':
      return edit(portableDraft())
    case 'edit':
      return edit(currentCase(v))
    case 'editDraft':
      return edit(draftData.items[Number(v)], Number(v))
    case 'versions': {
      const versions = await api('versions', { id: v })
      $('#versions').innerHTML =
        versions
          .reverse()
          .map(
            (c) =>
              `<details><summary>v${c.version} · ${esc(c.title)} · ${esc(c.status)} · ${esc(c.owner)}</summary><p>${esc(c.memo)}</p><p class="prose">${esc(c.question)}</p>${checkLabels(c.checks)}</details>`
          )
          .join('') || '<small>当前是第一个版本</small>'
      $('#versions').scrollIntoView({ block: 'center' })
      return
    }
    case 'addRule':
    case 'splitVerdicts':
    case 'removeRule':
      return alterRule(a, el, db, v)
    case 'saveCase': {
      const c = readEdit()
      if (editIndex !== null) {
        await api('validateDraft', { item: c })
        if (editNode !== null) {
          activeNodes()[editNode].links.push(editIndex)
          syncLinks(activeNodes()[editNode])
          chosen.add(editIndex)
          nodeFocus = editNode
          gapOnly = false
        }
        draftData.items[editIndex] = c
        modal.close()
        return go('doc', '', true)
      }
      const result = await saveItems([c])
      if (
        !c.id &&
        liveChecks(c).length &&
        (page === 'agents' || page === 'play') &&
        c.status !== '已归档' &&
        db.agents.length
      ) {
        selected = new Set([result[0].id])
        return configure([...selected], 'pilot')
      }
      await go(page, '', true)
      return toast(result[0].existing ? '已存在同题 ' + result[0].id : '已保存 ' + result[0].id)
    }
    case 'toRun':
      return configure([...selected])
    case 'tryCase':
      return configure([v], 'pilot')
    case 'variant':
      return suggest([v])
    case 'supplement':
      return suggest([...selected])
    case 'fromRep':
      return suggest([v], viewId)
    case 'issueVariant': {
      const [run, id] = v.split('|')
      return suggest([id], run)
    }
    case 'extendAll':
      return suggest(rep.ids, viewId)
    case 'extendIssues':
      return suggest(
        distinct(rep.issues.filter((x) => filter === '全部' || x.category === filter).map((x) => x.id)),
        viewId
      )
    case 'tagMistake': {
      const c = currentCase(v)
      if (c.levels.includes('错题级')) return toast('已在错题级中')
      await saveItems([{ ...c, levels: [...c.levels, '错题级'] }])
      await go(page, '', true)
      return toast('已加入错题级')
    }
    case 'compareAgent': {
      const options = db.agents
        .filter((a) => a.id !== rep.agent.id)
        .map((a) => [a.id, agentTitle(a) + ' · ' + protocols[a.type]])
      return dialog(
        '换 Agent 复测',
        `<p>沿用「${esc(rep.label)}」的 ${rep.ids.length} 道题。下一步可核对当前题目版本、执行次数与判分方式。</p>` +
          field('换一个被测 Agent', select('anotherAgent', options)) +
          '<small>新报告中可手动选择这批结果作参照。检查方式或裁判发生变化的题会单独标明。</small>',
        btn('取消', 'close') + btn('核对题单', 'switchAgain', rep.id, 'primary', 'right')
      )
    }
    case 'switchAgain':
    case 'again': {
      const r = byId(v)
      if (r.ids.some((id) => !currentCase(id))) throw Error('本机缺少该批题库，无法复测')
      selectedAgent = a === 'switchAgain' ? value('anotherAgent') : r.agent?.id || db.agents[0]?.id
      if (r.suite) {
        await chooseSuite(r.suite.id, true)
        runOpt.mode = r.kind === '试跑' ? 'pilot' : 'auto'
        if (r.kind === '试跑') runOpt.pilot = r.ids.length
      } else await configure(r.ids, r.kind === '试跑' ? 'pilot' : 'auto')
      runOpt.k = r.k
      runOpt.percent = r.sample.percent
      runOpt.label = r.label + ' · 复测'
      if (a === 'switchAgain') runOpt.label = r.label + ' · ' + findAgent(selectedAgent).name
      return go('play')
    }
    case 'first':
    case 'remove': {
      readPlan()
      runOpt.scope = '自选用例'
      runOpt.ids = runOpt.ids.filter((x) => x !== v)
      if (a === 'first') runOpt.ids.unshift(v)
      await go(page, '', true)
      $('#page details').open = true
      return
    }
    case 'start': {
      if (db.current?.status === '运行中') throw Error('当前已有批次在运行')
      readPlan()
      if (!runOpt.ids.length) throw Error('请先选择用例')
      const r = await api('run', { ...runOpt, versions: runOpt.ids.map((id) => planCase(id).version) })
      db.current = r
      activeId = r.id
      live()
      if (r.status === '运行中') await previewLog(r)
      window.scrollTo(0, 0)
      return toast('已启动，完成后自动生成报告')
    }
    case 'cancel':
      await api('cancel', { id: v })
      return toast('正在停止评测')
    case 'percent':
      $('#draw').value = v
      return
    case 'applySample':
      await api('sample', { id: rep.id, percent: Number(value('draw')), shuffle: v === 'shuffle' })
      await refresh()
      return go('search', '', true)
    case 'nodeReport': {
      const [run, id] = v.split('|')
      const data = await api('report?id=' + encodeURIComponent(run))
      if (!data.rows.some((row) => row.id === id)) throw Error('该批次尚无此题的执行结果')
      showEvidence(data, id, 1)
      modal.querySelector('.ruleGroup')?.scrollIntoView({ block: 'start' })
      return
    }
    case 'issueEvidence': {
      const [run, id, n] = v.split('|')
      const info = run === rep.id ? rep : await api('report?id=' + encodeURIComponent(run))
      return showEvidence(info, id, n)
    }
    case 'evidence':
      return showEvidence(rep, v)
    case 'turn':
      return showEvidence(evidence.run, evidence.id, v)
    case 'saveReview': {
      const { run, id, n } = evidence,
        reviewer = value('reviewer')
      const data = await api('review', {
        id: run.id,
        caseId: id,
        n,
        reviewer,
        note: value('reviewNote'),
        verdict: value('verdict')
      })
      sessionStorage['reviewName:' + projectId] = reviewer
      run.reviews[id + '-' + n] = data
      const next = run.rows.find((x) => x.id === id && !run.reviews[id + '-' + x.n])
      await refresh()
      await go(page, '', true)
      if (next) showEvidence(run, id, next.n)
      return toast(next ? '已保存，继续查看下一次回答' : '本题复核已保存')
    }
  }
}
async function change(t) {
  const id = t.id,
    v = t.value
  if (t.classList.contains('checkEnabled')) return alterRule('toggle', t, db)
  if (t.classList.contains('checkType')) return alterRule('type', t, db)
  if (id === 'stageJump') return jumpStage(v)
  if (id === 'agentType')
    return openAgent({
      id: agentDraft.id,
      revision: agentDraft.revision,
      type: v,
      name: value('agentName'),
      remember: $('#rememberKey')?.checked
    })
  if (id === 'agentAuth' || id === 'lookupAuth' || id === 'rememberKey') {
    if (id === 'agentAuth') $('#agentToken').value = ''
    if (id === 'lookupAuth') $('#lookupToken').value = ''
    return keyOptions()
  }
  if (id === 'docAgent') {
    selectedAgent = v
    return
  }
  if (id === 'suitePick') {
    readPlan()
    if (v) await chooseSuite(v)
    else resetSuite()
    return go('play', '', true)
  }
  if (id === 'suiteBefore') return viewSuite(inspectedSet.id, v)
  if (id === 'targetAgent') {
    readPlan()
    selectedAgent = v
    runOpt.judgeId = ''
    return go('play', '', true)
  }
  if (id === 'caseFile' && $('#caseFile')?.files.length) {
    incoming = await readCases($('#caseFile').files[0])
    return dialog(
      '导入到 ' + db.project.name,
      `<p>共 ${incoming.length} 题。新题按草稿保存，重复题保留现有设置。请核对角色、字段与测试环境。</p>${incoming.map((c) => '<p>' + esc(c.task) + ' · ' + esc(c.title) + '</p>').join('')}`,
      btn('确认导入', 'saveSet', '', 'primary')
    )
  }
  if (id === 'logBatch') {
    followLog = v === db.current?.id
    return go('logs', v, true)
  }
  if (id === 'file' && t.files[0]) {
    const file = t.files[0]
    if (file.size > 5e6) throw Error('文件不能超过 5 MB')
    const text = /\.docx$/i.test(file.name)
      ? (
          await api('unpack', {
            bytes: await new Promise((res, rej) => {
              const reader = new FileReader()
              reader.onload = () => res(reader.result.split(',')[1])
              reader.onerror = rej
              reader.readAsDataURL(file)
            })
          })
        ).text
      : await file.text()
    $('#docName').value = file.name
    $('#prdText').value = text
    $('#ai').checked = false
    $('#afterDesign').value = '0'
    $('[data-do="generate"]').textContent = '拆解并设计'
    captureDoc()
    t.value = ''
    return
  }
  if (id === 'afterDesign') {
    const b = $('[data-do="generate"]')
    b.textContent = Number(v) ? '设计并试跑 ' + v + ' 题' : '拆解并设计'
    return
  }
  if (t.hasAttribute('data-choose')) {
    const n = Number(t.dataset.choose)
    if (t.checked) chosen.add(n)
    else chosen.delete(n)
    redrawFlow()
    return
  }
  if (t.hasAttribute('data-pick')) {
    if (t.checked) selected.add(t.dataset.pick)
    else selected.delete(t.dataset.pick)
    return updateSelection()
  }
  if (['source', 'level', 'task', 'status'].includes(id)) {
    level = value('level')
    for (const button of $('.tierFilters button'))
      button.setAttribute('aria-pressed', button.dataset.v === level)
    task = value('task')
    group = value('source')
    status = value('status')
    return updateSelection()
  }
  if (id === 'scope') {
    readPlan()
    runOpt.scope = v
    runOpt.ids = scopeIds(v)
    return go('play', '', true)
  }
  if (['mode', 'pilot', 'judgeAgent'].includes(id)) {
    readPlan()
    $('#estimate').innerHTML = estimate()
    return
  }
  if (id === 'viewId') return go(page, v, true)
  if (id === 'baseline') {
    baseId = v
    return go('report', '', true)
  }
  if (id === 'issueFilter') {
    filter = v
    return go('search', '', true)
  }
}
document.addEventListener('input', (e) => {
  if (e.target.id === 'agentURL') previewAddress()
  if (['agentURL', 'lookupURL'].includes(e.target.id)) keyOptions()
  if (e.target.id.startsWith('agent') && $('#probeResult')) $('#probeResult').hidden = true
  if (e.target.id === 'logQuery') {
    logQuery = e.target.value
    $('#logRows').innerHTML = logRows(logData, logFilter, logQuery)
  }
  if (e.target.id === 'q') {
    query = e.target.value
    updateSelection()
  }
  if (e.target.id === 'k' || e.target.id === 'percent') {
    syncDial(e.target)
    readPlan()
    $('#estimate').innerHTML = estimate()
  }
})
document.addEventListener('change', (e) => change(e.target).catch((err) => toast(err.message, true)))
document.addEventListener('keydown', (e) => {
  if (e.target.matches('.plotpick') && ['Enter', ' '].includes(e.key)) {
    e.preventDefault()
    e.target.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  }
  const menu = $('#pageMenu')
  if (menu?.open && e.key === 'Escape') {
    menu.open = false
    menu.querySelector('summary').focus()
  }
})
document.addEventListener('click', async (e) => {
  const menu = $('#pageMenu')
  if (menu?.open && !e.target.closest('#pageMenu summary')) menu.open = false
  const el = e.target.closest('[data-do]')
  if (!el || el.disabled) return
  el.disabled = true
  try {
    await click(el)
  } catch (err) {
    toast(err.message, true)
  } finally {
    el.disabled = false
  }
})
async function navigate() {
  const [target, id] = location.hash.slice(1).split('/')
  if (target === 'logs') followLog = !id || decodeURIComponent(id) === db.current?.id
  await go(
    Object.hasOwn(pages, target) ? target : 'home',
    id &&
      (target === 'logs'
        ? batches().some((x) => x.id === decodeURIComponent(id))
        : byId(decodeURIComponent(id)))
      ? decodeURIComponent(id)
      : ''
  )
}
window.addEventListener('popstate', () => navigate().catch((err) => toast(err.message, true)))
async function tick() {
  try {
    const { current } = await api('progress')
    if (current?.status === '运行中') {
      activeId = current.id
      db.current = current
      live()
      await syncLogs(current)
    } else if (activeId || current?.id !== db.current?.id) {
      activeId = ''
      await refresh()
      if ((page === 'home' || page === 'play') && !modal.open) {
        if (page === 'play' && current && byId(current.id)) await go('report', current.id)
        else await go(page, '', true)
      } else live()
      await syncLogs(current)
      if (!modal.open) toast(current?.message || '评测完成')
    }
  } catch (err) {
    if (page === 'logs') toast('日志刷新失败 · ' + err.message, true)
  }
  setTimeout(tick, activeId ? 1500 : 5200)
}
try {
  if (!projectId) $('#page').innerHTML = chooser(await api('projects'))
  else {
    await refresh()
    await navigate()
    if (db.current?.status === '运行中') activeId = db.current.id
    tick()
  }
} catch (e) {
  $('#page').innerHTML = '<a href="/">返回项目</a>　' + esc(e.message)
  console.error(e)
}
