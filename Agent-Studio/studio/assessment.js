import { operators, fieldTitle } from './evidence.mjs'
import { $, $$, esc, btn, link, pill, opts, input, field } from './widgets.js'
import { layerPill, judgments, correctionControls } from './release.js'
import { numberChecks, counts, segments, layers, toolHints } from './criteria.mjs'
import { voteControls } from './panels.js'

const model = (r) => r.type === 'semantic'
const scope = (r) =>
  (r.turn ? (r.history ? '截至第 ' : '第 ') + r.turn + ' 轮' : r.type === 'field' ? '最后一轮' : '整题') +
  (r.businessPath ? ' · 必引明细 ' + esc(r.businessPath) : '')
const groupName = (isLLM) => (isLLM ? 'LLM 裁判' : '规则裁判')
const badge = (r) => pill(r.code, model(r) ? 'violet' : 'cold')
export function breakdown(checks) {
  const { rules, llm, off } = counts(checks)
  return (rules + llm ? '规则 ' + rules + ' · LLM ' + llm : '未启用判分项') + (off ? ' · 停用 ' + off : '')
}
export function checkLabels(checks) {
  const rules = checks.every((x) => x.code) ? checks : numberChecks(checks)
  return [false, true]
    .map((isLLM) => {
      const items = rules.filter((x) => model(x) === isLLM)
      if (!items.length) return ''
      return `<div class="ruleList"><b>${groupName(isLLM)}</b>${items
        .map(
          (r) => `<div class="readRule">${badge(r)}<div>
      ${r.enabled === false ? pill('已停用', 'gold') : ''}${layerPill(r)} <b>${esc(r.name || r.label)}</b> · ${scope(r)}
      ${r.type === 'field' ? '<p>' + esc(fieldTitle(r)) + '</p>' : r.value ? `<p>${esc(r.value)}</p>` : ''}${r.basis ? `<small>依据　${esc(r.basis)}</small>` : ''}
    </div></div>`
        )
        .join('')}</div>`
    })
    .join('')
}
function editorItem(r, db, idx) {
  const semantic = model(r),
    enabled = r.enabled !== false,
    types = Object.entries(db.typeNames)
  return `<article class="check ruleCard ${enabled ? '' : 'disabledRule'}" data-index="${idx}" data-label="${esc(r.label || '')}" data-type="${esc(r.type)}" data-existing="${esc(r.value || '')}">
    <div class="between ruleHeader"><div class="actions"><span class="ruleNumber">${badge(r)}</span>
<select aria-label="检查方式" class="checkType">${opts(types, r.type)}</select>
<select aria-label="判分级别" class="checkLayer">${opts(Object.entries(layers), r.layer || 'required')}</select>
<label class="row">第<input class="checkTurn" type="number" min="0" max="12" value="${Number(r.turn) || 0}" aria-label="检查轮次">轮</label>
    </div><div class="actions">
    <label class="ruleSwitch"><input type="checkbox" role="switch" class="checkEnabled" aria-label="启用 ${esc(r.code)}" ${enabled ? 'checked' : ''}><span>${enabled ? '已启用' : '已停用'}</span></label>
    ${btn('移除', 'removeRule', '', 'small')}</div></div>
${
  r.type === 'field'
    ? `<div class="stack fieldCheck">
<div class="pair"><select aria-label="证据来源" class="checkOrigin">${opts(
        [
          ['response', '接口 JSON 响应'],
          ['lookup', '只读 GET 回查']
        ],
        r.origin || 'response'
      )}</select>
<input class="checkPath" aria-label="字段路径" placeholder="如 cart.items.0.qty" maxlength="160" value="${esc(r.path)}"></div>
<div class="pair"><select aria-label="比较方式" class="checkOp">${opts(Object.entries(operators), r.op || 'equal')}</select>
<input class="checkValue" aria-label="预期值" placeholder='如 1、true 或 "1"' maxlength="900" value="${esc(r.value)}"></div>
<small>点号分隔，数组从 0 开始。数字和布尔值按类型比较，字符串可加双引号。留空路径或缺字段会标记待核实。检查存在或空值时无需预期值。</small></div>`
    : `<textarea class="checkValue" aria-label="检查内容" rows="${semantic ? 3 : 1}" maxlength="900" placeholder="${semantic ? '一条可独立判断的标准，如明确说明退款期限' : toolHints[r.type] ? '填写工具名或调用条件' : '检查的文本，如 订单号'}">${esc(r.value)}</textarea>`
}
    ${toolHints[r.type] ? '<small>' + esc(toolHints[r.type]) + '。按工具名精确匹配，缺轨迹时待核实。</small>' : ''}
    ${
      semantic
        ? `<div class="judgeScope"><label><input type="checkbox" class="checkHistory" ${r.history ? 'checked' : ''}> 跨轮核对，需引用前文和本轮（指定第 2 轮及以后）</label>
      <label>必引业务明细 <input class="checkBusiness" aria-label="必引业务明细" maxlength="160" value="${esc(r.businessPath)}" placeholder="可选，如 data.items 或 card.summary"></label>
      <small>只填写可发给裁判的 JSON 路径。选中字段会脱敏留存，缺失、超限或未引用时转为待核实。留空仅使用原有证据。</small></div>`
        : ''
    }
    ${semantic ? '<div class="splitVerdicts">' + link('按句号或分号拆成多条', 'splitVerdicts') + '</div>' : ''}
    <div class="criteriaMeta"><input class="checkName" maxlength="120" aria-label="判分项名称" value="${esc(r.name)}" placeholder="判分项名称（可选）"><input class="checkBasis" maxlength="400" aria-label="判分依据" value="${esc(r.basis)}" placeholder="依据，如 PRD 第 3.1 节（可选）"></div>
  </article>`
}
export function editor(c, db) {
  const rules = numberChecks(c.checks).map((r, i) => ({ ...r, idx: i }))
  return `<section id="rules"><div class="between"><h3>逐条判分</h3><small id="ruleCount">${breakdown(c.checks)}</small></div>
    <small>红线失败会拦下整批，成功必需决定本题通过，质量诊断只作观察。轮次为 0 时，业务字段取最后一轮，其他项检查整题。停用项保留设置。LLM 未过将独立复判一次。</small>
    ${[false, true]
      .map(
        (isLLM) => `<section class="ruleGroup ${isLLM ? 'llmGroup' : ''}">
      <div class="between"><b>${groupName(isLLM)}</b>${link(isLLM ? '添加 LLM 标准' : '添加规则', 'addRule', isLLM ? 'semantic' : 'include', 'add')}</div>
      <div id="${isLLM ? 'llmItems' : 'ruleItems'}">${rules
        .filter((r) => model(r) === isLLM)
        .map((r) => editorItem(r, db, r.idx))
        .join('')}</div>
    </section>`
      )
      .join('')}
  </section>`
}
function readOne(el, db) {
  const get = (s) => el.querySelector(s)?.value.trim() || ''
  const type = get('.checkType'),
    op = get('.checkOp')
  const value = type === 'field' && ['empty', 'nonempty', 'present'].includes(op) ? '' : get('.checkValue')
  const unchanged = type === el.dataset.type && el.dataset.existing === value
  return {
    type,
    layer: get('.checkLayer'),
    turn: Number(get('.checkTurn')),
    ...(type === 'semantic'
      ? { history: !!el.querySelector('.checkHistory')?.checked, businessPath: get('.checkBusiness') }
      : {}),
    ...(type === 'field' ? { path: get('.checkPath'), origin: get('.checkOrigin'), op } : {}),
    value,
    name: get('.checkName'),
    basis: get('.checkBasis'),
    enabled: el.querySelector('.checkEnabled').checked,
    label:
      unchanged && el.dataset.label
        ? el.dataset.label
        : db.typeNames[type] + (value && type !== 'semantic' ? ' · ' + value.slice(0, 54) : '')
  }
}
export function readRules(db) {
  return $$('#rules .check')
    .sort((a, b) => Number(a.dataset.index) - Number(b.dataset.index))
    .map((el) => readOne(el, db))
}
function renumber(db) {
  const els = $$('#rules .check').sort((a, b) => Number(a.dataset.index) - Number(b.dataset.index))
  const rules = numberChecks(els.map((el) => readOne(el, db)))
  for (const [i, r] of rules.entries()) {
    const el = els[i]
    el.querySelector('.ruleNumber').innerHTML = badge(r)
    el.querySelector('.checkEnabled').setAttribute('aria-label', '启用 ' + r.code)
    el.querySelector('.ruleSwitch span').textContent = r.enabled ? '已启用' : '已停用'
    el.classList.toggle('disabledRule', !r.enabled)
  }
  $('#ruleCount').textContent = breakdown(rules)
}
export function alterRule(action, el, db, type) {
  const card = el.closest('.check')
  let idx = Math.max(-1, ...$$('#rules .check').map((e) => Number(e.dataset.index))) + 1
  function add(r, i = idx++) {
    const host = $(model(r) ? '#llmItems' : '#ruleItems')
    host.insertAdjacentHTML('beforeend', editorItem({ ...r, code: '' }, db, i))
    return host.lastElementChild
  }
  let focus
  if (action === 'addRule') {
    if ($$('#rules .check').length >= 32) throw Error('每题最多 32 条判分项')
    focus = add({ type: type || 'include' })
  }
  if (action === 'removeRule') card.remove()
  if (action === 'splitVerdicts') {
    const r = readOne(card, db),
      parts = segments(r.value)
    if (parts.length < 2) throw Error('请用句号、分号或换行分隔独立标准')
    if ($$('#rules .check').length + parts.length - 1 > 32) throw Error('拆分后超过每题 32 项，请分成多道题')
    card.querySelector('.checkValue').value = parts.shift()
    for (const value of parts) focus = add({ ...r, value, label: '', name: '' })
  }
  if (action === 'type') {
    const r = readOne(card, db)
    const previousIndex = Number(card.dataset.index)
    if (
      r.type === 'field' ||
      card.dataset.type === 'field' ||
      toolHints[r.type] ||
      toolHints[card.dataset.type]
    ) {
      r.value = ''
      r.label = db.typeNames[r.type]
    }
    card.remove()
    focus = add(r, previousIndex)
    focus.parentNode.replaceChildren(
      ...Array.from(focus.parentNode.children).sort(
        (a, b) => Number(a.dataset.index) - Number(b.dataset.index)
      )
    )
  }
  renumber(db)
  if (focus) {
    focus.scrollIntoView({ block: 'nearest' })
    focus.querySelector('.checkPath,.checkValue')?.focus({ preventScroll: true })
  }
}
function gradeEvidence(c, row, g) {
  const title = scope(g),
    evidence = g.basis || c.evidence || c.source
  if (g.type === 'field')
    return `<details class="criterionEvidence"><summary>核验依据 · ${title}</summary><p class="source">${esc(evidence)}</p><p class="prose">${esc(g.proof || '没有取得该字段')}</p></details>`
  let quote = ''
  if (g.turn)
    quote = (g.history ? row.messages?.slice(0, g.turn).join('\n\n') : row.messages?.[g.turn - 1]) || ''
  else if (g.type === 'include' || g.type === 'exclude') {
    const matches =
      row.turns?.map((v, i) => ({ reply: v.reply, n: i + 1 })).filter((v) => v.reply.includes(g.value)) || []
    if (matches.length) quote = matches.map((x) => '第 ' + x.n + ' 轮　' + x.reply).join('\n')
  }
  return `<details class="criterionEvidence"><summary>查看判分依据 · ${title}</summary>
    ${evidence ? `<div class="source">${esc(evidence)}</div>` : ''}
    ${g.proof ? `<p class="source">${esc(g.proof)}</p>` : ''}
    <small>${quote ? '所核对的原话' : '当次原始作答与操作'}</small>
    <div class="prose">${esc(quote || row.output || '本次没有可用的原始作答')}</div>
  </details>`
}
export function verdicts(run, c, row) {
  const groups = [false, true]
    .map((isLLM) => {
      const items = row.grades.filter((g) => g.code.startsWith(isLLM ? 'M' : 'R'))
      const disabled = (c.omittedChecks || []).filter((r) => model(r) === isLLM)
      if (!items.length && !disabled.length) return ''
      return `<section class="ruleGroup ${isLLM ? 'llmGroup' : ''}"><div class="between"><b>${groupName(isLLM)}</b><small>通过 ${items.filter((x) => x.pass).length} / ${items.length} 项${disabled.length ? ' · 停用 ' + disabled.length : ''}</small></div>
      ${items
        .map(
          (g) => `<article class="gradeItem" data-verdict="${esc(g.code)}"><div class="between">
      <span>${layerPill(g)} <b>${esc(g.code)}</b>　${esc(g.name || g.label)}</span>${pill(g.fault ? (isLLM ? '裁判异常' : g.origin === 'lookup' ? '回查异常' : '执行异常') : g.pending ? '证据不足 / 待核实' : g.pass ? '通过' : '未过', g.fault || g.pending ? 'gold' : g.pass ? 'good' : 'red')}</div>
      ${g.type === 'field' ? '<p class="rubric">' + esc(fieldTitle(g)) + '</p>' : g.value ? `<p class="rubric">${scope(g)} · ${esc(g.value)}</p>` : ''}
      <p class="prose">${esc(g.reason)}</p>${g.hint ? `<p class="source">复核补充　${esc(g.hint)}</p>` : ''}${judgments(g)}${gradeEvidence(c, row, g)}
      ${voteControls(run, row, g)}${correctionControls(run, row, g)}</article>`
        )
        .join('')}
      ${disabled.map((r) => `<div class="offGrade">${badge(r)}　${esc(r.name || r.label)} · 已停用，未执行</div>`).join('')}
    </section>`
    })
    .join('')
  return `<div><h3>逐条判分</h3>${groups || '<small>本次没有收到判分记录。</small>'}</div>`
}
