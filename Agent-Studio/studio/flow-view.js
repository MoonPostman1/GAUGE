import { fieldTitle } from './evidence.mjs'
import { $, esc, btn, link, pill, select, tabs } from './widgets.js'
import { numberChecks, counts } from './criteria.mjs'

const selectedChecks = (d, n, i) => {
  const codes = n.refs?.[i]
  return numberChecks(d.items[i].checks).filter((x) => !codes || codes.includes(x.code))
}
export const linkedChecks = (d, n, chosen) =>
  n.links.filter((i) => chosen.has(i) && selectedChecks(d, n, i).some((r) => r.enabled !== false))
function route(edge, nodes, focus) {
  const { points, box, from, to } = edge
  const a = points.at(-2),
    z = points.at(-1)
  const angle = (Math.atan2(z.y - a.y, z.x - a.x) * 180) / Math.PI
  const isReturn = nodes[to].y < nodes[from].y - 5
  const active = from === focus || to === focus
  const ink = active ? '#0a7869' : isReturn ? '#9364a9' : '#869fa9'
  const path = points.map((p) => p.x + ',' + p.y).join(' ')
  return `<g class="route ${active ? 'activeRoute' : ''}"><polyline points="${path}" fill="none" stroke="${ink}" stroke-width="${active ? 2.4 : 1.6}" stroke-linejoin="round"/>
    <path d="M0 0 L-9 -4.6 L-9 4.6 Z" transform="translate(${z.x} ${z.y}) rotate(${angle})" fill="${ink}"/>
    ${
      box
        ? `<g transform="translate(${box.x} ${box.y})"><rect width="${box.width}" height="${box.height}" rx="6" fill="${active ? '#d7f5ea' : '#eef3f6'}" stroke="${active ? '#aadccc' : '#d8e4e9'}"/>
    ${box.lines.map((s, j) => `<text x="${box.width / 2}" y="${j * 16 + 16}" text-anchor="middle" font-size="12" fill="${active ? '#115f51' : '#405564'}">${esc(s)}</text>`).join('')}</g>`
        : ''
    }</g>`
}
function shape(n, focus, gaps) {
  const selected = n.i === focus,
    covered = n.count > 0,
    ink = covered && !n.needsEvidence ? '#006c57' : '#a45811'
  const tag = n.start ? '起点' : n.end ? '终点' : n.decision ? '判断' : '步骤'
  const score = n.needsEvidence
    ? '待补业务证据'
    : covered
      ? `规则 ${n.rules}  ·  LLM ${n.llm}`
      : n.inactive
        ? '检查停用'
        : n.links.length
          ? '未选入'
          : n.omitted
            ? '超出题数'
            : '待补题'
  const label = `${tag} · ${n.title} · ${score}`
  return `<g transform="translate(${n.x} ${n.y})" class="stage ${n.needsEvidence ? 'needsEvidence' : ''} ${gaps && covered ? 'mutedStage' : 'node ' + (covered ? 'hit' : 'gapNode')}" opacity="${gaps && covered ? 0.27 : 1}" role="button" tabindex="0" data-do="focusNode" data-v="${n.i}" aria-pressed="${selected}" aria-label="${esc(label)}">
  <title>${esc(label)}</title>
  ${selected ? `<rect x="-4" y="-4" width="${n.width + 8}" height="${n.height + 8}" rx="15" stroke="${ink}" stroke-width="2" fill="none"/>` : ''}
  <rect width="${n.width}" height="${n.height}" rx="11" stroke="${covered && !n.needsEvidence ? '#6cb6a1' : '#dfa253'}" stroke-width="1.4" fill="${covered && !n.needsEvidence ? '#f3fcf8' : '#fff9ef'}" ${covered ? '' : 'stroke-dasharray="5 3"'}/>
  ${n.decision ? '<path d="M18 9l8 8-8 8-8-8Z" fill="#6356ac"/>' : `<circle cx="18" cy="17" r="6" fill="${ink}"/>`}
  <text x="31" y="21" font-size="11.5" fill="${n.decision ? '#6356ac' : ink}" font-weight="600">${tag} ${String(n.i + 1).padStart(2, '0')}</text>
  <text x="199" y="21" fill="${ink}" font-size="12" font-weight="600" text-anchor="end">${score}</text>
  ${n.lines.map((s, j) => `<text x="14" y="${j * 19 + 46}" font-size="13.5" fill="#183445" font-weight="600">${esc(s)}</text>`).join('')}</g>`
}
export function linkedDetail(d, n, chosen, library, adjacent = '', runs = []) {
  const existing = new Set(d.items.map((c) => c.existing))
  const available = library.filter((c) => c.status !== '已归档' && !existing.has(c.id))
  if (!n)
    return '<aside class="flowDetail"><div class="empty">当前流程的每个节点都有选中的用例。</div></aside>'
  return `<aside class="flowDetail"><div class="between">${pill(n.count ? '已关联 ' + n.count + ' 题' : '待覆盖', n.count ? 'good' : 'gold')}<small>${n.line ? '原文 L' + n.line : '待核对'}</small></div>
  <h3>${esc(n.title)}</h3>${adjacent}
  <div class="flowQuote">${esc(n.evidence || n.task)}</div>
  ${n.links
    .map((i) => {
      const c = d.items[i],
        last = c.existing && runs.find((r) => r.ids.includes(c.existing)),
        checks = selectedChecks(d, n, i),
        { llm, rules } = counts(checks)
      return `<section class="linkedCase"><div class="between">${link(c.existing || '题 ' + (i + 1), 'reveal', i)}
    ${btn(chosen.has(i) ? '取消选择' : '选入', 'toggleNode', i, 'small')}${link('取消关联', 'unbindNode', n.i + '|' + i)}</div>
    <b>${esc(c.title)}</b><small>${esc(n.linkReasons?.[i] || '已关联')}　规则裁判 ${rules}　LLM 裁判 ${llm}</small>
    ${checks.map((r) => `<div class="refRule">${pill(r.code, r.type === 'semantic' ? 'violet' : 'cold')} ${r.enabled === false ? '已停用 · ' : ''}${esc(r.name || r.label)}${r.type === 'field' ? ' · ' + esc(fieldTitle(r)) : r.value ? ' · ' + esc(r.value) : ''}</div>`).join('')}
    <div class="actions">${c.existing ? link('编辑判分项', 'edit', c.existing) : link('编辑判分项', 'editDraft', i)}
    ${last ? link('上次判分', 'nodeReport', last.id + '|' + c.existing) : ''}</div>
    ${last ? `<small>${esc(last.label)} · 按当批规则</small>` : ''}</section>`
    })
    .join('')}
  ${n.omitted ? '<p>部分用例超出题数上限，可提高上限后重新拆解。</p>' : ''}
  ${btn('为此节点补题', 'addNodeCase', n.i, 'wide', 'add')}
  ${
    d.items.some((_, i) => !n.links.includes(i))
      ? `<details><summary>关联本次其他草稿</summary>${select(
          'nodeLink',
          d.items.flatMap((c, i) => (n.links.includes(i) ? [] : [[i, i + 1 + ' · ' + c.title]]))
        )}${btn('确认关联', 'bindNode', n.i, 'small')}</details>`
      : ''
  }
  ${
    available.length
      ? `<details><summary>从用例库关联</summary>${select(
          'nodeCase',
          available.map((c) => [c.id, c.id + ' · ' + c.title])
        )}${btn('关联库中用例', 'linkExisting', n.i, 'small')}</details>`
      : ''
  }
  </aside>`
}
export function toolbar(d, current) {
  if (!d.flows?.length) return ''
  return `<div class="processNav">${d.flows.map((x, i) => btn(x.name, 'changeFlow', i, i === current ? 'primary small' : 'small')).join('')}
    ${d.nodes.length ? btn('验收题分组', 'changeFlow', '-1', current === -1 ? 'primary small' : 'small') : ''}</div>`
}
function overview(chart, nodes, focus) {
  const { width, height, edges } = chart
  return `<aside class="chartOverview">
    <h3>全图导航</h3><small>点击节点定位</small>
    <svg viewBox="-12 -12 ${width + 24} ${height + 24}" aria-label="全图缩略导航">
      ${edges.map((e) => `<polyline points="${e.points.map((p) => p.x + ',' + p.y).join(' ')}" fill="none" stroke="#b0c5c3" stroke-width="1.2" vector-effect="non-scaling-stroke"/>`).join('')}
      ${nodes
        .map(
          (n) => `<g transform="translate(${n.x} ${n.y})" data-do="jumpStage" data-v="${n.i}">
        <title>${esc(n.title)}</title>
        <rect width="${n.width}" height="${n.height}" rx="12" fill="${n.i === focus ? '#007761' : n.count ? '#b4e4d5' : '#f7d09a'}" />
        <text x="106" y="${n.height / 2}" text-anchor="middle" dominant-baseline="central" font-size="45" font-weight="600" fill="${n.i === focus ? 'white' : n.count ? '#175a4b' : '#88470d'}">${n.i + 1}</text>
      </g>`
        )
        .join('')}
      <rect id="mapWindow" rx="8" fill="#06846a" fill-opacity=".055" stroke="#06846a" vector-effect="non-scaling-stroke" stroke-width="1.2" pointer-events="none"/>
    </svg>
  </aside>`
}
function updateWindow() {
  const frame = $('#mapWindow'),
    svg = $('#processSvg')
  if (!frame || !svg) return
  const b = svg.parentElement,
    r = svg.viewBox.baseVal,
    scale = svg.width.baseVal.value / r.width
  frame.setAttribute('x', b.scrollLeft / scale)
  frame.setAttribute('y', b.scrollTop / scale)
  frame.setAttribute('width', Math.min(r.width, b.clientWidth / scale))
  frame.setAttribute('height', Math.min(r.height, b.clientHeight / scale))
}
document.addEventListener(
  'scroll',
  (e) => {
    if (e.target.classList?.contains('chartViewport')) updateWindow()
  },
  true
)
export function diagram(d, chart, chosen, focus, gaps, library, expanded, runs) {
  const nodes = chart.nodes.map((n, i) => {
    const checked = linkedChecks(d, n, chosen)
    return {
      ...n,
      i,
      count: checked.length,
      needsEvidence: checked.some((k) =>
        selectedChecks(d, n, k).some((r) => r.enabled !== false && r.type === 'field' && !r.path)
      ),
      inactive: !checked.length && n.links.some((k) => chosen.has(k)),
      ...counts(checked.flatMap((k) => selectedChecks(d, n, k)))
    }
  })
  const list = nodes.filter((n) => !gaps || !n.count)
  const n = list.find((n) => n.i === focus) || list[0]
  const coverage = nodes.filter((n) => n.count).length
  const adj = n
    ? chart.edges
        .filter((e) => e.from === n.i || e.to === n.i)
        .map((e) => {
          const next = e.from === n.i
          const target = nodes[next ? e.to : e.from]
          return link(
            (next ? '→ ' : '← ') + (e.label ? e.label + ' · ' : '') + target.title,
            'jumpStage',
            target.i
          )
        })
        .join('')
    : ''
  const { width, height } = chart
  const issues = chart.unsupported.length
    ? `<div class="notice warning">以下行的图形语法未解析，请核对原文 L${chart.unsupported.join('、L')}。</div>`
    : ''
  if (!nodes.length) return issues
  const edges = chart.edges.map((e) => route(e, nodes, n?.i)).join('')
  return `<div class="between diagramTitle"><div><h3>业务全流程图　${coverage} / ${nodes.length} 节点已关联</h3>
  <small>${chart.edges.length} 条连线　·　${nodes.filter((n) => n.needsEvidence).length} 个节点待补证据。关联仅说明有检查涉及此步，不能证明所有条件均满足。</small></div>
  ${tabs(['全部节点', '只看缺口'], gaps ? '只看缺口' : '全部节点', 'gapFilter')}</div>
  ${issues}
  <div class="graphBar">
    ${select(
      'stageJump',
      list.map((v) => [
        v.i,
        (v.needsEvidence ? '△ ' : v.count ? '✓ ' : '○ ') + String(v.i + 1).padStart(2, '0') + ' · ' + v.title
      ]),
      n?.i
    )}
    <div class="actions">
      ${btn('−', 'magnify', '0.8', 'small')}<span id="diagramPercent"></span>${btn('＋', 'magnify', '1.25', 'small')}
      ${btn('100%', 'fitDiagram', 'native', 'small')}${btn('全图', 'fitDiagram', 'all', 'small')}${btn('适宽', 'fitDiagram', 'width', 'small')}
      ${btn(expanded ? '退出全屏' : '全屏', 'expandDiagram', '', 'small')}${btn('下载 SVG', 'exportDiagram', '', 'small', 'down')}
    </div>
  </div>
  <div class="flowSplit chartLayout">
    ${expanded && nodes.length > 5 ? overview(chart, nodes, n?.i) : ''}
    <div class="flowCanvas chartViewport sequence" tabindex="0" aria-label="业务流程画布">
      <svg id="processSvg" role="group" aria-label="${esc(chart.name)}" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" font-family="PingFang SC,Microsoft YaHei,sans-serif">
        <title>${esc(chart.name)}</title>${edges}${nodes.map((v) => shape(v, n?.i, gaps)).join('')}
      </svg>
    </div>
    ${linkedDetail(d, n, chosen, library, adj ? `<div class="adjacent">${adj}</div>` : '', runs)}
  </div>
  <div class="between graphHelp"><div>${pill('● 有关联', 'good')}　${pill('○ 待覆盖', 'gold')}　${pill('◆ 判断', 'violet')}</div>
  <small>拖动画布查看路径，点击节点检查判分项。选“全图”查看所有分支和回路。</small></div>`
}
export function resizeChart(mode = 'width', index = null) {
  const svg = $('#processSvg')
  if (!svg) return
  const box = svg.parentElement,
    rect = svg.viewBox.baseVal
  const w = (box.clientWidth - 6) / rect.width,
    h = (box.clientHeight - 6) / rect.height
  const old = svg.width.baseVal.value / rect.width
  const z =
    mode === 'native'
      ? 1
      : mode === 'width'
        ? Math.min(1.12, w)
        : mode === 'all'
          ? Math.min(1.12, w, h)
          : Math.max(0.08, Math.min(Number(mode), 3))
  const cx = (box.scrollLeft + box.clientWidth / 2) / old,
    cy = (box.scrollTop + box.clientHeight / 2) / old
  svg.setAttribute('width', rect.width * z)
  svg.setAttribute('height', rect.height * z)
  $('#diagramPercent').textContent = Math.round(z * 100) + '%'
  if (index !== null) {
    const stage = svg.querySelector('g[data-v="' + Number(index) + '"]')
    if (stage) {
      const r = stage.getBoundingClientRect(),
        b = box.getBoundingClientRect()
      box.scrollBy(r.left + r.width / 2 - b.left - b.width / 2, r.top + r.height / 2 - b.top - b.height / 2)
    }
  } else if (typeof mode === 'number')
    box.scrollTo(cx * z - box.clientWidth / 2, cy * z - box.clientHeight / 2)
  else box.scrollTo(0, 0)
  updateWindow()
  return z
}
export function saveChart(name) {
  const svg = $('#processSvg').cloneNode(true)
  const view = svg.viewBox.baseVal
  const w = Math.max(Math.ceil(view.width), 690),
    h = Math.ceil(view.height) + 94
  svg.setAttribute('width', w)
  svg.setAttribute('height', h)
  const dx = -(w - view.width) / 2
  svg.setAttribute('viewBox', `${dx} -94 ${w} ${h}`)
  const stages = svg.querySelectorAll('.stage')
  for (const node of stages) {
    node.setAttribute('opacity', 1)
    node.removeAttribute('tabindex')
    node.removeAttribute('role')
    node.querySelector('rect[x="-4"]')?.remove()
  }
  const count = svg.querySelectorAll('.hit,.mutedStage').length
  svg.insertAdjacentHTML(
    'afterbegin',
    `<rect x="${dx}" y="-94" width="${w}" height="${h}" fill="#fff"/>
    <text x="${dx + 22}" y="-58" font-size="21" font-weight="600" fill="#14344a">${esc(name)}</text>
    <text x="${dx + 22}" y="-28" font-size="14" fill="#007561">● 已关联 ${count} / ${stages.length} 个节点</text>
    <text x="${dx + 218}" y="-28" font-size="14" fill="#a45811">○ 待覆盖 ${stages.length - count}</text>
    <text x="${dx + 333}" y="-28" font-size="14" fill="#6356ac">◆ 判断</text>
    <text x="${dx + 418}" y="-28" font-size="14" fill="#405564">关联依据为已选检查，非执行结果</text>`
  )
  const url = URL.createObjectURL(
    new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' })
  )
  const a = document.createElement('a')
  a.href = url
  a.download = name.replace(/[\\/]/g, '-') + '.svg'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 3000)
}
let drag
document.addEventListener('pointerdown', (e) => {
  const canvas = e.target.closest('.chartViewport')
  if (canvas && e.pointerType === 'mouse' && e.button === 0 && !e.target.closest('.stage')) {
    drag = { canvas, x: e.clientX + canvas.scrollLeft, y: e.clientY + canvas.scrollTop }
    canvas.setPointerCapture(e.pointerId)
  }
})
document.addEventListener('pointermove', (e) => {
  if (drag) drag.canvas.scrollTo(drag.x - e.clientX, drag.y - e.clientY)
})
for (const event of ['pointerup', 'pointercancel'])
  document.addEventListener(event, () => {
    drag = null
  })
