const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)]
const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  )
const icons = {
  agents: 'M8 4h8v6H8z M12 10v4 M3 20v-5h6v5z M15 20v-5h6v5z M6 15v-2h12v2',
  logs: 'M4 3h16v18H4z M8 8h8 M8 12h8 M8 16h5',
  like: 'M7 10H3v11h4z M7 10l5-7q3-1 3 2l-1 4h5q3 0 2 3l-2 7q-.5 2-3 2H7',
  dislike: 'M7 14H3V3h4z M7 14l5 7q3 1 3-2l-1-4h5q3 0 2-3l-2-7q-.5-2-3-2H7',
  home: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  doc: 'M14 3H5v18h14V8z M14 3v6h5 M9 13h6 M9 17h4',
  book: 'M4 4h16v16H4z M8 4v16 M12 9h5 M12 13h3',
  play: 'M6 4l14 8-14 8z',
  report: 'M4 3v17h17 M9 15v-4 M14 15V5 M19 15V8',
  check: 'M5 12l5 5L20 6 M21 12a9 9 0 1 1-8-9',
  target:
    'M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0 M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M12 2v4 M18 12h4 M12 18v4 M2 12h4',
  layers: 'M2 7l10-5 10 5-10 5z M2 12l10 5 10-5 M2 17l10 5 10-5',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0 M15 15l6 6',
  alert: 'M12 8v5 M12 16v.5 M12 3L2 21h20z',
  add: 'M5 12h14 M12 5v14',
  right: 'M4 12h16 M14 6l6 6-6 6',
  close: 'M6 6l12 12 M6 18L18 6',
  down: 'M12 3v12 M7 10l5 5 5-5 M4 15v5h16v-5',
  gear: 'M4 7h4m5 0h7M4 17h8m5 0h3 M13 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0M17 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0',
  back: 'M20 12H4 M10 6l-6 6 6 6',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M12 6v6l4 2',
  spark: 'M10 4l2.3 6.7L19 13l-6.7 2.3L10 22l-2.3-6.7L1 13l6.7-2.3z M19 2v6 M16 5h6'
}
const icon = (name, size = 17) =>
  `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]}"/></svg>`
const btn = (label, action, v = '', cls = '', ico = '') =>
  `<button type="button" class="${cls}" data-do="${action}" data-v="${esc(v)}" aria-label="${esc(label || '关闭')}">${ico ? icon(ico) : ''}${esc(label)}</button>`
const link = (label, action, v, ico) => btn(label, action, v, 'link', ico)
const pill = (s, cls = '') => `<span class="pill ${cls}">${esc(s)}</span>`
const tag = (s) =>
  pill(
    s,
    {
      黄金级: 'gold',
      必过级: 'good',
      错题级: 'red',
      挑战级: 'violet',
      在用: 'good',
      草稿: 'cold',
      试跑: 'cold',
      改善: 'good',
      下降: 'red',
      题目或检查变更: 'gold'
    }[s] || ''
  )
const time = (s) =>
  new Date(s).toLocaleString('zh-CN', {
    timeZone: 'Asia/Shanghai',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  })
const pct = (v) => (v == null ? '—' : Number((100 * v).toFixed(1)) + '%')
const delta = (v) =>
  v == null
    ? '—'
    : `<span class="${v < 0 ? 'danger' : v > 0 ? 'up' : 'dim'}">${v > 0 ? '+' : ''}${Number(v.toFixed(1))} 个百分点</span>`
const rate = (s) => (s?.total ? s.count + ' / ' + s.total : '—')
const opts = (values, sel) =>
  values
    .map((x) => {
      const [v, t] = Array.isArray(x) ? x : [x, x]
      return `<option value="${esc(v)}" ${String(sel) === String(v) ? 'selected' : ''}>${esc(t)}</option>`
    })
    .join('')
const head = (h, t, tools = '') =>
  `<div class="heading"><div><h1>${esc(h)}</h1><p>${esc(t)}</p></div><div class="actions">${tools}</div></div>`
const table = (labels, rows) =>
  rows
    ? `<div class="table"><table><thead><tr>${labels.map((s) => '<th>' + s + '</th>').join('')}</tr></thead><tbody>${rows}</tbody></table></div>`
    : '<div class="empty">暂无符合条件的记录</div>'
const tabs = (values, sel, action) =>
  `<div class="tabs">${values.map((x) => btn(x, action, x, x === sel ? 'on' : '')).join('')}</div>`
const field = (label, body) => `<label class="field">${esc(label)}${body}</label>`
const input = (id, value = '', placeholder = '', type = 'text', extra = '') =>
  `<input id="${id}" type="${type}" value="${esc(value)}" placeholder="${esc(placeholder)}" ${extra}>`
const area = (id, value = '', rows = 3, placeholder = '') =>
  `<textarea id="${id}" rows="${rows}" placeholder="${esc(placeholder)}">${esc(value)}</textarea>`
const select = (id, values, sel, cls = '') =>
  `<select id="${id}" class="${cls}">${opts(values, sel)}</select>`
const stat = (name, n, unit, caption, ico) =>
  `<div class="card stat"><div class="between">${esc(name)}<span class="symbol">${icon(ico, 16)}</span></div><div class="number">${esc(n)}<em>${esc(unit)}</em></div><small>${esc(caption)}</small></div>`
const value = (id) => $('#' + id)?.value || ''
const distinct = (a) => [...new Set(a)]

export {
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
}
