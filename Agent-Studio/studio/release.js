import {
  $,
  esc,
  btn,
  link,
  pill,
  time,
  pct,
  rate,
  field,
  input,
  area,
  select,
  value,
  distinct
} from './widgets.js'
import { meter } from './instruments.js'
import { layerOf } from './criteria.mjs'

export const suiteName = (v) => v.name + ' · v' + v.version
export function freezeForm(db, ids) {
  const names = distinct(db.suites.map((v) => v.name))
  return `<div class="inset">保存所选 ${ids.length} 题的题面、步骤、判分方式、停用项与顺序。修改题库后，这份快照仍可独立复测。</div>
  ${field('评测集名称 · 同名自动递增版本', input('freezeName', names[0] || db.project.name + ' 验收集', '', 'text', 'list="suiteNames" maxlength="60"'))}
  <datalist id="suiteNames">${names.map((x) => '<option value="' + esc(x) + '"></option>').join('')}</datalist>
  ${field('版本说明', area('freezeNote', '', 2, '本次覆盖的范围或变更原因'))}
  <details><summary>核对题单 · ${ids.length} 题</summary>${ids
    .map((id) => {
      const c = db.cases.find((x) => x.id === id)
      return `<p>${esc(c.title)} · v${c.version} · ${esc(c.status)}</p>`
    })
    .join('')}</details>`
}
export function suiteList(db) {
  return (
    db.suites
      .map(
        (s) => `<div class="between inset"><div><b>${esc(suiteName(s))}</b>
    <p>${s.size} 题 · ${time(s.created)} · ${s.digest.slice(0, 10)}</p>
    <small>${esc(s.note)}</small></div><div class="actions">
    ${link('查看差异', 'viewSuite', s.id)}${btn('使用此版', 'useSuite', s.id, 'small', 'play')}</div></div>`
      )
      .join('') ||
    '<div class="inset">在用例库勾选题目，或在运行评测时点击「冻结评测集」。同名快照会自动生成新版本。</div>'
  )
}
export function suiteDetails(v, db, checkLabels) {
  const diff = (rows) =>
    rows
      .map(
        (x) => `<div class="entry">${pill(x.type, x.type === '移除' ? 'red' : 'cold')}<div>${esc(x.title)}
    <small>　${[x.from, x.to]
      .filter(Boolean)
      .map((n) => 'v' + n)
      .join(' → ')}　${esc(x.detail)}</small></div></div>`
      )
      .join('') || '<small>没有变化</small>'
  return `<div class="inset"><b>${v.size} 题 · ${time(v.created)}</b><p>${esc(v.note || '未填写说明')}</p><small>版本指纹　${esc(v.digest)}</small></div>
    ${db.suites.length > 1 ? field('选择参照版本', select('suiteBefore', [['', '同名上一版'], ...db.suites.filter((s) => s.id !== v.id).map((s) => [s.id, suiteName(s)])], v.before?.id)) : ''}
    ${v.before ? `<div><h3>相对 ${esc(suiteName(v.before))} · ${v.changes.length} 处变化</h3>${diff(v.changes)}</div>` : ''}
    <div><h3>冻结后原题的变化 · ${v.current.length} 处</h3>${diff(v.current)}</div>
    <h3>冻结题单</h3>${v.cases
      .map(
        (c, i) => `<details><summary>${i + 1}　${esc(c.title)} · v${c.version}</summary>
      <p>${esc(c.levels.join('、'))}</p><p class="prose">${esc(c.question)}</p><div class="source">${esc(c.expected)}</div>${checkLabels(c.checks)}</details>`
      )
      .join('')}`
}
const numbers = [
  ['passRate', '正式通过率下限 %'],
  ['lookupRate', '回查通过率下限 % · 0 关闭'],
  ['minSample', '最低随机校准项数', 500, 1],
  ['agreement', '人机一致率下限 %'],
  ['growth', 'P95 耗时涨幅上限 %', 1000],
  ['maxMs', 'P95 耗时上限 ms · 0 关闭', 3600000],
  ['costGrowth', '被测端费用涨幅上限 %', 1000]
]
const toggles = [
  ['requireBaseline', '要求可比历史全量基线'],
  ['noRegression', '通过率不得低于基线'],
  ['checkLatency', '限制 P95 耗时涨幅'],
  ['checkAgreement', '有 LLM 核心判分时检查人机一致率'],
  ['checkCost', '限制被测端费用涨幅（需接口报告每轮费用和币种）'],
  ['includeChallenge', '把普通挑战题纳入正式通过率']
]
export function gateForm(p) {
  return `<div class="inset">规则仅用于新批次的上线建议。红线覆盖所有题，必过级每次都要通过。放行需完整运行冻结评测集，原始分和校准分均保留。</div>
    <div class="pair">${numbers.map(([id, label, max = 100, min = 0]) => field(label, input('gate-' + id, p[id], '', 'number', `min="${min}" max="${max}"`))).join('')}</div>
    <div class="stack">${toggles.map(([id, label]) => `<label class="row"><input type="checkbox" id="gate-${id}" ${p[id] ? 'checked' : ''}>${label}</label>`).join('')}</div>
    <small>基线采用同一项目、环境、Agent、冻结内容、运行次数、裁判与正式范围一致且判分完整的最近全量批次，按开跑时的校准成绩锁定。关闭「要求可比历史全量基线」后，没有基线时跳过相对指标。</small>
    <small>随机校准从正式题有效的核心模型判断中抽取，取抽查比例与最低项数中的较大值，最多抽取全部。样本不足会待复核。P95 统计包含回查的单次执行耗时。</small>`
}
export function readPolicy() {
  const out = {}
  for (const [id, label, max = 100, min = 0] of numbers) {
    const v = value('gate-' + id)
    if (!v || !Number.isInteger(Number(v)) || +v < min || +v > max)
      throw Error(label + ' 请填写 ' + min + ' 到 ' + max + ' 的整数')
    out[id] = Number(v)
  }
  for (const [id] of toggles) out[id] = $('#gate-' + id).checked
  return out
}
const colors = { block: 'red', ok: 'good', wait: 'gold', skip: '' }
const labels = { block: '拦下', ok: '符合', wait: '待复核', skip: '已跳过' }
export function releaseCard(r) {
  if (!r.gate) return '<div class="inset">历史批次沿用原有判分方式，未设置上线门禁。</div>'
  const { status, checks, metrics: m, reference: b } = r.gate
  const c = r.calibration
  const issues = checks
    .filter((x) => ['wait', 'block'].includes(x.status))
    .sort((a, b) => Number(a.status === 'wait') - Number(b.status === 'wait'))
  const style = status === '拦下' ? 'block' : status === '待复核' ? 'wait' : 'ok'
  const policy = r.gate.policy
  const rowLabels = { block: '拦下', wait: '待复核', ok: '符合', skip: '跳过' }
  const signal = { block: 'fail', wait: 'pending', ok: 'pass' }[style]
  return `<div class="releaseGrid">
    <section class="scope scales"><div class="between"><h2>通过率与校准</h2>
    <div class="row"><small>▼ 项目门槛</small>${c.queue.length ? btn('人工校准 · ' + Object.keys(c.corrections).length + '/' + c.queue.length, 'queue', '', 'small', 'search') : ''}</div></div>
    ${meter('原始通过率', r.score.rate, '机器判分', rate(r.score) + ' 次', 0)}
    ${meter('校准后通过率', r.calibrated.rate, '含人工校准', rate(r.calibrated) + ' 次', 1)}
    ${meter('正式通过率', m.rate, '门禁口径', rate(m) + ' 次', 2, policy?.passRate)}
    ${meter('随机样本人机一致率', c.rate, '误放 ' + c.falsePass + ' · 误拒 ' + c.falseFail, '已核 ' + c.rated + ' / ' + c.target + ' 项', 3, checks.some((x) => x.name === '人机一致率') ? policy?.agreement : null)}
    </section>
    <section class="card gateCard ${style} ${signal}">
    <div class="between"><h2>上线建议</h2>${link('项目门禁', 'policy', '', 'gear')}</div>
    <div class="between"><strong class="goStatus">${esc(status)}</strong>
    ${r.suite ? link(suiteName(r.suite), 'viewSuite', r.suite.id, 'layers') : pill('未冻结')}</div>
    <p>${esc(issues.length ? issues.map((x) => x.name).join('、') + ' 需处理' : '本批满足已配置条件。上线操作由你决定。')}</p>
    <div class="checkIndex">${checks.map((x, i) => `<div class="between" title="${esc(x.detail)}"><span><span class="mono">${String(i + 1).padStart(2, '0')}</span>　${esc(x.name)}</span>${pill(rowLabels[x.status], colors[x.status])}</div>`).join('')}</div>
    </section></div>
    <section class="gateNotes stack">
    <details class="gateChecks"><summary>门禁明细 · ${checks.length} 项　${issues.length ? esc(issues[0].detail) : '查看判定依据'}</summary>
      ${checks.map((x) => `<div class="entry">${pill(labels[x.status], colors[x.status])}<b>${esc(x.name)}</b><span>${esc(x.detail)}</span></div>`).join('')}
      <small>门禁基线　${b ? esc(b.label) + ' · ' + time(b.created) + ' · ' + esc(b.id) : '未选取'}　·　单独选择报告参照不会改动门禁。被测端 P95　${m.p95 == null ? '未采集' : m.p95 + ' ms'}　·　Token　${m.tokens ?? '未完整采集'}　·　被测端费用　${m.cost == null ? '未完整采集' : Number(m.cost.toPrecision(8)) + ' ' + esc(m.currency)}</small>
    </details>
    ${
      c.history.length
        ? `<details><summary>校准记录 · ${c.history.length} 次</summary>${c.history
            .slice()
            .reverse()
            .map(
              (x) =>
                `<div class="entry"><div><b>${esc(x.key)} · ${actionTitle(x.action)}</b><p>${esc(x.note)}</p><small>${esc(x.reviewer)} · ${time(x.at)}</small></div></div>`
            )
            .join('')}</details>`
        : ''
    }
    <small class="basis">门禁采用本批锁定的条件和校准结果。下方原始指标、批次对比和问题清单保留机器判分。点赞、点踩和整题抽查均不改分。</small>
    </section>`
}
const actionTitle = (action) => ({ pass: '人工通过', fail: '人工未过', clear: '已撤销' })[action]
export function queueView(r, tab = '优先处理') {
  const cal = r.calibration
  const filters = {
    优先处理: (q) => !q.done && (q.sample || q.flagged || !q.pass),
    待核实: (q) => q.pass == null,
    随机样本: (q) => q.sample,
    已校准: (q) => q.done,
    全部: () => true
  }
  const cases = new Map(r.cases.map((c) => [c.id, c]))
  return `<p>先处理弃判、分歧和点踩，再核对未过项与随机通过项。一致率只计算固定随机样本，待核实项单列。点开一条查看原话和引用。</p>
    <div class="tabs">${Object.keys(filters)
      .map((t) => btn(t + ' ' + cal.queue.filter(filters[t]).length, 'queue', t, t === tab ? 'on' : ''))
      .join('')}</div>
    <div class="stack">${
      cal.queue
        .filter(filters[tab])
        .map((q) => {
          const item = cases.get(q.id)
          const g = item.checks.find((x) => x.code === q.code)
          return `<div class="between inset"><div class="detail"><b>${esc(item.title)} · 第 ${q.n} 次 · ${q.code}</b>
        <p>${esc(g.name || g.value)}</p>${pill(q.pass == null ? '待核实' : q.pass ? '原判通过' : '原判未过', q.pass == null ? 'gold' : q.pass ? 'good' : 'red')}
        ${q.sample ? pill('随机样本', 'cold') : ''}${q.flagged ? pill('已点踩', 'gold') : ''}
        ${q.done ? pill(actionTitle(cal.corrections[q.key].action), 'violet') : ''}</div>
        ${btn(q.done ? '查看' : '去校准', 'inspectGrade', q.key, 'small', 'right')}</div>`
        })
        .join('') || '<div class="inset">当前列表已处理完毕。</div>'
    }</div>`
}
export function correctionControls(run, row, g) {
  if (!run.calibration || row.error || g.type !== 'semantic' || g.fault || !row.output) return ''
  const x = run.calibration.corrections[[row.id, row.n, g.code].join('/')]
  return `<details class="correction"><summary>人工校准 · ${x ? actionTitle(x.action) : '保留原判'} </summary>
    ${x ? `<p>${esc(x.reviewer)} · ${time(x.at)}　${esc(x.note)}</p>` : ''}
    <small>此操作会重算校准分和上线建议。原始判分与全部操作记录保留。</small>
    <div class="pair tight">${field('校准人', input('operator' + g.code, x?.reviewer || sessionStorage['reviewName:' + run.project.id] || '', '', 'text', 'maxlength="40"'))}
    ${field('校准或撤销依据', input('reason' + g.code, '', '引用具体答复或证据', 'text', 'maxlength="600"'))}</div>
    <div class="actions tight">${btn('人工通过', 'calibrate', g.code + '|pass', 'small') + btn('人工未过', 'calibrate', g.code + '|fail', 'small danger') + (x ? link('撤销校准', 'calibrate', g.code + '|clear') : '')}</div></details>`
}
export const layerPill = (g) =>
  pill(layerOf(g), g.layer === 'red' ? 'red' : g.layer === 'diagnostic' ? 'violet' : '')
export function judgments(g) {
  return (g.reviews || [])
    .map(
      (
        v,
        i
      ) => `<div class="judgment"><b>${i ? '独立复判' : '初判'} · ${v.fault ? '异常' : v.pass == null ? '待核实' : v.pass ? '通过' : '未过'}</b>
    <p>${esc(v.reason)}</p>
    ${v.attempts?.length ? `<small>${v.attempts.map((a, j) => esc((j ? '重试 ' + j : '请求') + ' · 上限 ' + a.budget + ' · ' + a.reason + (a.tokens != null ? ' · ' + a.tokens + ' token' : ''))).join('<br>')}</small>` : ''}
    ${v.refs.map((ref) => `<div class="source"><b>${esc(ref.id)}</b>　${esc(ref.text)}</div>`).join('')}</div>`
    )
    .join('')
}
export function toolTimeline(row) {
  const evidence =
    row.turns?.flatMap((t, i) =>
      (t.business || []).map(
        (b) =>
          `<div class="inset tight"><b>第 ${i + 1} 轮 · ${esc(b.path)}</b> ${b.warning ? pill(b.warning, 'gold') : ''}
    ${b.rows.map((x) => `<div class="prose">${pill(x.id, 'cold')} ${esc(x.text)}</div>`).join('')}</div>`
      )
    ) || []
  const business = evidence.length
    ? `<details class="toolTimeline businessDetails" open><summary>业务明细 · 接口响应</summary>${evidence.join('')}</details>`
    : ''
  if (!row.turns?.some((t) => t.trace)) return business
  return (
    business +
    `<details class="toolTimeline"  open><summary>工具调用轨迹 · ${row.turns.flatMap((t) => t.trace?.calls || []).length} 次</summary>
    <small>仅表示接口返回的调用记录。实际业务结果以独立回查为准。</small>
    ${row.turns
      .map((t, i) =>
        !t.trace
          ? ''
          : `<div class="inset tight"><b>第 ${i + 1} 轮</b>
      ${t.trace.calls
        .map(
          (
            call
          ) => `<div class="entry">${pill(call.id, 'cold')}<div><b>${esc(call.name)}</b> ${esc(call.status)}
        <div class="prose">${esc(call.args ? JSON.stringify(call.args) : '参数未知')}</div></div></div>`
        )
        .join('')}
      ${!t.trace.complete ? pill(t.trace.warning, 'gold') : !t.trace.calls.length ? '　未调用工具' : ''}</div>`
      )
      .join('')}</details>`
  )
}
