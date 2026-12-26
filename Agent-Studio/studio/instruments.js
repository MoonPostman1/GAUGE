import { esc, time, rate, pct, btn, input } from './widgets.js'

const vio = '#af9bff',
  lime = '#c2fa64',
  amber = '#fbd368',
  coral = '#ff7048'
const pol = (x, y, r, deg) => [
  x + Math.cos((deg * Math.PI) / 180) * r,
  y + Math.sin((deg * Math.PI) / 180) * r
]
const line = (a, b, c, w = 1) =>
  `<path d="M${a[0]} ${a[1]}L${b[0]} ${b[1]}" stroke="${c}" stroke-width="${w}" />`
const textAt = (x, y, v, size = 13, color = '#a2ab9e', anchor = 'middle', cls = '') =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${color}" text-anchor="${anchor}" ${cls}>${v}</text>`
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('')
export function logoField() {
  let lines = range(46, (i) => {
    const y = i - 22,
      c = i < 30 ? lime : '#8fcb59'
    let p = 'M0 ' + (110 + y * 0.8)
    for (let x = 0; x <= 570; x += 3) {
      const amp = Math.exp(-(((x - 292) / 174) ** 2)),
        v = Math.sin(x / 36 + i * 0.065) * Math.sin(x / 104 + i * 0.025)
      p += ` L${x} ${(105 + amp * (v * 96 + y * 0.86) + y * 0.55).toFixed(1)}`
    }
    return `<path d="${p}" stroke="${c}" stroke-width=".95" opacity="${i % 6 === 0 ? 0.96 : 0.58}"/>`
  })
  return `<svg class="logoField" viewBox="0 0 570 213" aria-hidden="true" fill="none">${lines}
${range(39, (i) => line([i * 15, 2], [i * 15, i % 5 ? 6 : 11], '#596457', 0.9) + line([i * 15, 211], [i * 15, i % 5 ? 207 : 202], '#596457', 0.9))}
</svg>`
}

function dial(r) {
  const z = (r.score.rate || 0) * 96,
    angle = (i) => 134 + (272 * i) / 96
  return `<svg class="dial" role="img" viewBox="0 0 362 290" aria-label="执行通过率 ${pct(r.score.rate)}"><g fill="none" stroke="#42483f" stroke-width=".75">
${[112, 144].map((r) => `<path d="M${pol(181, 154, r, 134).join(' ')} A${r} ${r} 0 1 1 ${pol(181, 154, r, 406).join(' ')}"/>`).join('')}</g>
${range(49, (i) => line(pol(181, 154, 144, angle(2 * i)), pol(181, 154, i % 6 ? 148 : 154, angle(2 * i)), i % 6 ? '#677163' : '#b2bdaa', i % 6 ? 0.8 : 1.4))}
${range(96, (i) => line(pol(181, 154, 116, angle(i + 0.5)), pol(181, 154, 138, angle(i + 0.5)), i < Math.round(z) ? lime : '#343e30', 4))}
${range(5, (i) => {
  let [x, y] = pol(181, 154, 99, angle(24 * i))
  return textAt(x, y + 4, i * 25, 12, '#97a58e')
})}
<g transform="translate(181 154) rotate(${angle(z)})"><path d="M141 0l13-6v12Z" fill="#ebffc8"/></g>
${textAt(181, 126, '执行通过率', 16, '#c2cec0', 'middle', 'font-family="PingFang SC,sans-serif"')}
${textAt(174, 183, pct(r.score.rate).replace('%', ''), 55, lime, 'middle', 'letter-spacing="-4" font-weight="500"')}${textAt(251, 181, '%', 23, lime)}
${textAt(181, 222, rate(r.score), 18, '#e2eadf')}
${textAt(181, 257, esc(time(r.created).slice(0, 5) + '   /   ' + r.kind), 14, '#9ba597', 'middle', 'font-family="PingFang SC,sans-serif"')}
</svg>`
}
function chart(points, idx) {
  const dates = points.map((r) => time(r.created))
  const days = dates.map((stamp) => esc(stamp.slice(0, 5)))
  const sameDay = new Set(days).size === 1 && points.length > 1
  const times = points.map((r) =>
    new Date(r.created).toLocaleTimeString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })
  )
  const dataA = points.map((r) => r.score.rate),
    dataB = points.map((r) => (r.score.size ? r.score.all / r.score.size : 0))
  const X = (i) => (points.length === 1 ? 336 : 61 + (i * 560) / (points.length - 1)),
    Y = (n) => 187 - 140 * n
  const pts = (d, b) => d.map((v, i) => [X(i), Y(v / b)].join(',')).join(' ')
  const series = (d, b, c, second = false) =>
    `<polyline points="${pts(d, b)}" fill="none" stroke-linejoin="round" stroke="${c}" stroke-width="${second ? 2.1 : 2.8}" ${second ? 'stroke-dasharray="6 5"' : ''}/>${range(points.length, (i) => `<circle cx="${X(i)}" cy="${Y(d[i] / b)}" r="${idx === i ? 5.4 : 3.6}" fill="${i === idx ? c : '#11190f'}" stroke="${c}" stroke-width="2" />`)}`
  return `<svg viewBox="0 0 661 235" class="trendGraph" role="group" aria-label="同一 Agent 最近全量趋势">
<defs><linearGradient id="trendFill" x1="0" x2="0" y1="0" y2="1"><stop stop-color="${lime}" stop-opacity=".13"/><stop offset="1" stop-color="${lime}" stop-opacity="0"/></linearGradient></defs>
${range(5, (i) => line([49, Y(i / 4)], [646, Y(i / 4)], '#353e35', 0.8) + textAt(40, Y(i / 4) + 5, i * 25 + '%', 12.5, '#a1a99e', 'end'))}
${range(points.length, (i) => line([X(i), 42], [X(i), 190], i === idx ? '#a7bca0' : '#313a31', i === idx ? 1 : 0.8) + textAt(X(i), 224, sameDay ? esc(times[i]) : days[i], 13, i === idx ? lime : '#a0ad9e'))}
<polygon points="${X(0)},187 ${pts(dataA, 1)} ${X(points.length - 1)},187" fill="url(#trendFill)"/>
${series(dataB, 1, vio, true)}${series(dataA, 1, lime)}
${textAt(X(idx), Y(dataA[idx]) - 15, pct(dataA[idx]), 16, lime)}
${textAt(X(idx), Y(dataB[idx]) + 19, pct(dataB[idx]), 15, vio)}
${range(points.length, (i) => `<rect x="${X(i) - 39}" y="2" width="78" height="231" role="button" tabindex="0" data-do="plotPoint" data-v="${i}" aria-label="${esc(points[i].label)} ${esc(time(points[i].created))}" aria-pressed="${i === idx}" fill="transparent" class="plotpick"><title>${esc(points[i].label)} · ${esc(time(points[i].created))}　${pct(dataA[i])} / ${pct(dataB[i])}</title></rect>`)}</svg>`
}

export function panorama(points, idx, r) {
  return `<section class="scope panorama">
<div class="gaugeFace">${dial(r)}</div>
<div class="graph"><div class="between"><h2>同一 Agent · 全量趋势</h2><div class="row"><span class="legend">执行通过率</span><span class="legend blue">每次都过占比</span></div></div>
${points.length ? chart(points, idx) : '<p>完成全量评测后可在这里查看变化趋势。</p>'}
<div class="between"><small>${points.length ? '选择数据点查看批次 · 题库或判分有变化时请核对可比题' : '本次为试跑'}</small>${r ? btn(time(r.created) + ' 报告', 'report', r.id, 'link', 'right') : ''}</div></div></section>`
}
export function segments(ratio) {
  const active = Math.round(24 * (ratio ?? 0))
  return `<svg class="segments" viewBox="0 0 120 11" aria-hidden="true">${range(24, (i) => `<rect x="${i * 5}" width="3.6" height="11" fill="${i < active ? lime : '#383d35'}"/>`)}</svg>`
}

function socket(x, y, c) {
  return `<g transform="translate(${x},${y})"><circle r="13" fill="#181d18" stroke="#586055"/><circle r="9" fill="#080a08"/><circle r="5" fill="${c}"/><circle r="3" fill="${c}" opacity=".24" stroke="${c}" stroke-width="7"/></g>`
}

export function wiring(a) {
  const color = !a.ready ? amber : a.remember || (a.auth === 'none' && a.lookupAuth !== 'bearer') ? lime : vio
  return `<svg viewBox="0 0 678 167" class="wires" aria-label="配置关系图">
<g fill="none" stroke-linecap="round" stroke-width="2.5" stroke="${color}" ${!a.ready ? 'stroke-dasharray="6 6"' : ''}>
<path d="M98 77H170C220 77 212 30 255 30H345Q372 30 372 69V77H564" />
<path d="M98 77H170C220 77 212 119 255 119H340Q377 119 390 90Q403 77 430 77" stroke="#51614a" opacity=".55"/>
${a.lookupURL ? '<path d="M565 77C530 77 528 137 471 137H315C271 137 263 94 227 94H98" stroke="#af9bff" stroke-dasharray="5 5"/>' : ''}
</g>
${socket(97, 77, color)}${socket(564, 77, color)}${a.lookupURL ? socket(97, 99, vio) : ''}
${textAt(15, 82, 'GAUGE', 16, '#dde5da', 'start')}${textAt(585, 82, 'Agent', 16, '#dde5da', 'start')}
${textAt(285, 18, { http: 'HTTP POST', openai: 'Chat Completions', dify: 'Dify Chat', workflow: 'Dify Workflow' }[a.type], 14, color)}${a.lookupURL ? textAt(411, 160, '只读回查  ·  GET', 14, vio) : ''}
</svg>`
}

function face(name, val, min, max) {
  const angle = -225 + (270 * (Math.min(max, Math.max(min, val)) - min)) / (max - min)
  return `<svg viewBox="0 0 122 122"><defs>
<linearGradient id="metal${name}" x1="0" y1="0" x2=".6" y2="1"><stop stop-color="#62675e"/><stop offset=".28" stop-color="#3d423c"/><stop offset=".7" stop-color="#1c1f1b"/><stop offset="1" stop-color="#2d322a"/></linearGradient>
<radialGradient id="core${name}" cx=".4" cy=".2" r=".86"><stop stop-color="#444940"/><stop offset=".78" stop-color="#2a2e28"/><stop offset="1" stop-color="#242922"/></radialGradient></defs>
<circle cx="61" cy="64" r="45" fill="#070907"/>
${range(41, (i) => line(pol(61, 61, 46, -225 + 6.75 * i), pol(61, 61, i % 5 ? 52 : 56, -225 + 6.75 * i), -225 + 6.75 * i <= angle ? lime : '#737c70', i % 5 ? 1.4 : 2))}
<circle cx="61" cy="61" r="42" fill="url(#metal${name})" stroke="#697166" stroke-width=".8"/>
${range(64, (i) => line(pol(61, 61, 36, i * 5.625), pol(61, 61, 41, i * 5.625), '#090c09', 1))}
<circle cx="61" cy="61" r="34" fill="url(#core${name})" stroke="#555e50"/>
${line(pol(61, 61, 18, angle), pol(61, 61, 37, angle), lime, 4)}
<circle cx="61" cy="61" r="3" fill="#131810"/>
${textAt(61, 118, name === 'k' ? '1 – 20' : '0 – 100', 11, '#b3b9af')}</svg>`
}
export function dialField(name, caption, val, min, max) {
  return `<div class="knobbox">
 <div class="encoder" data-dial="${name}" tabindex="0" role="slider" aria-valuemin="${min}" aria-valuemax="${max}" aria-valuenow="${val}" aria-label="${caption}" title="上下拖动，或用方向键调节">${face(name, val, min, max)}</div>
 <div><label for="${name}">${caption}</label>
 <div class="adjustValue">${input(name, val, '', 'number', `min="${min}" max="${max}"`)}${name === 'percent' ? ' %' : ''}</div>
 <div class="row bump">${[-1, 1].map((sign) => `<button type="button" class="small" data-do="adjust" data-v="${name}|${sign}" aria-label="${sign < 0 ? '减少' : '增加'}${caption}">${sign < 0 ? '−' : '+'}</button>`).join('')}</div>
 </div></div>`
}
export function syncDial(el) {
  const target = document.querySelector('[data-dial="' + el.id + '"]')
  if (!target) return
  const val = Number(el.value),
    min = Number(el.min),
    max = Number(el.max)
  target.setAttribute('aria-valuenow', Math.min(max, Math.max(min, val)))
  target.innerHTML = face(el.id, val, min, max)
}
function setDial(name, val) {
  const el = document.getElementById(name)
  const next = Math.max(Number(el.min), Math.min(Number(el.max), Math.round(val)))
  if (String(next) === el.value) return
  el.value = next
  el.dispatchEvent(new Event('input', { bubbles: true }))
}
export function adjustDial(data) {
  const [name, delta] = data.split('|')
  const el = document.getElementById(name)
  setDial(name, Number(el.value) + Number(delta) * (name === 'k' ? 1 : 5))
}
export function bindDials() {
  let drag
  document.addEventListener('pointerdown', (e) => {
    const dial = e.target.closest('[data-dial]')
    if (!dial || e.button !== 0 || !e.isPrimary) return
    e.preventDefault()
    dial.focus({ preventScroll: true })
    dial.setPointerCapture(e.pointerId)
    const name = dial.dataset.dial
    drag = {
      dial,
      id: e.pointerId,
      name,
      initial: Number(document.getElementById(name).value),
      x: e.clientX,
      y: e.clientY,
      scale: dial.getBoundingClientRect().width
    }
  })
  document.addEventListener('pointermove', (e) => {
    if (drag?.id !== e.pointerId || !drag.dial.isConnected) return
    const { name, initial, x, y, scale } = drag
    setDial(name, initial + ((e.clientX - x + (y - e.clientY)) / scale) * (name === 'k' ? 13 : 70))
  })
  for (const evt of ['pointerup', 'pointercancel', 'lostpointercapture'])
    document.addEventListener(evt, (e) => {
      if (drag?.id === e.pointerId) drag = null
    })
  document.addEventListener('keydown', (e) => {
    const name = e.target.dataset?.dial
    if (!name) return
    const el = document.getElementById(name),
      v = Number(el.value)
    const keys = {
      ArrowLeft: v - 1,
      ArrowDown: v - 1,
      ArrowRight: v + 1,
      ArrowUp: v + 1,
      Home: el.min,
      End: el.max
    }
    if (Object.hasOwn(keys, e.key)) {
      e.preventDefault()
      setDial(name, keys[e.key])
    }
  })
}
export function forecast(pilot, total) {
  if (!Number.isSafeInteger(total) || total < pilot) return '<p class="warn">请核对每题次数</p>'
  const bars = Math.min(total, 100),
    rows = bars > 48 ? 2 : 1,
    cols = Math.max(16, Math.ceil(bars / rows))
  return `<div class="forecast"><div class="between">
 <div>最多 <strong class="mono">${String(total).padStart(3, '0')}</strong> 次</div>
 <div class="mono"><div class="warn">▪ 试跑　${pilot} 次</div><div class="up">▪ 全量　${total - pilot} 次</div></div></div>
 ${bars ? `<svg viewBox="0 0 ${cols * 10} ${rows * 20}" preserveAspectRatio="none" aria-hidden="true">${range(cols * rows, (i) => `<rect x="${(i % cols) * 10}" y="${Math.floor(i / cols) * 20}" width="8" height="17" fill="${i >= bars ? '#353a33' : i < Math.round((pilot / total) * bars) ? amber : lime}"/>`)}</svg>` : ''}</div>`
}

// The four shapes remain distinguishable without colour.
const signals = [
  'M0 29H52L60 29V14H88V29H148',
  'M0 21H46L53 27L63 6L74 36L84 14L93 24H148',
  'M0 23H49 M99 23H148',
  'M0 30H36L43 9L50 30H58L67 9 M81 35L89 15H96L103 35L111 15H148'
]

export const shapeName = { pass: '通过', fail: '未满足', pending: '证据待核', fault: '异常' }
export function pulse(state) {
  const path = signals[{ pass: 0, fail: 1, pending: 2, fault: 3 }[state]]
  if (!path) return '—'
  return `<svg viewBox="0 0 148 44" preserveAspectRatio="none" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6">
 <path d="${path}" vector-effect="non-scaling-stroke" ${state === 'pending' ? 'stroke-dasharray="4 4"' : ''}/>${state === 'pending' ? '<circle cx="74" cy="23" r="8" stroke-dasharray="3 3"/>' : ''}</svg>`
}

export function meter(t, rate, note, detail, idx, threshold) {
  const val = pct(rate),
    c = idx === 1 ? vio : idx === 2 ? amber : lime
  return `<div class="measure">
 <div><h3>${t}</h3><small>${note}</small></div>
 <svg viewBox="0 0 322 68" role="img" aria-label="${t} ${val}${threshold != null ? ' · 门槛 ' + threshold + '%' : ''}">
${range(51, (i) => line([8 + i * 6, 13], [8 + i * 6, i % 5 ? 17 : 20], i % 5 ? '#545f51' : '#869581', 1))}
${range(100, (i) => line([8 + 3 * i, 26], [8 + 3 * i, 40], i < Math.round(rate * 100) ? c : '#374036', 2.05))}
${range(5, (i) => textAt(8 + 75 * i, 59, 25 * i, 11, '#9eab9a'))}
${threshold != null ? `<path fill="#fff" d="M${8 + 3 * threshold} 22l-5-9h10Z"/>${textAt(Math.max(21, Math.min(291, 8 + 3 * threshold)), 10, threshold + '%', 12, '#edf4ea')}` : ''}</svg>
 <div class="mScore mono"><b>${val}</b><small>${detail}</small></div></div>`
}

export function distribution(groups) {
  const colors = [lime, coral, '#9e87ff', amber, '#cca3ff', '#8a9488']
  const total = groups.reduce((n, c) => n + c, 0)
  if (!total) return ''
  // Render each execution separately for small runs, and use proportional widths for large batches.
  let offset = 0
  return `<svg class="distribution" viewBox="0 0 ${total} 20" preserveAspectRatio="none" aria-hidden="true">${groups
    .map((count, i) => {
      const start = offset
      offset += count
      if (total > 160) return `<rect x="${start}" width="${count}" height="20" fill="${colors[i]}"/>`
      return range(count, (j) => `<rect x="${start + j}" width=".83" height="20" fill="${colors[i]}"/>`)
    })
    .join('')}</svg>`
}
