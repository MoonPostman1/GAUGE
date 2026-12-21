// Parse declarative data only. Never run imported directives, CSS, links or HTML.
import ELK from 'elkjs/lib/elk.bundled.js'
import { requireThat } from './catalog.mjs'

function tidy(str) {
  return str
    .trim()
    .replace(/^["']|["']$/g, '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/\s+/g, ' ')
}
function ref(str) {
  const m = str
    .trim()
    .match(/^([\w\u3400-\u9fff-]+?)\s*(?:\[\s*(.*?)\s*\]|\{\s*(.*?)\s*\}|\(\(?\s*(.*?)\s*\)?\))?$/)
  if (!m) return
  return { key: m[1], title: tidy(m[2] || m[3] || m[4] || ''), decision: !!m[3] }
}
function createChart(name, orientation = 'DOWN') {
  const nodes = [],
    edges = [],
    unsupported = [],
    index = new Map()
  const node = (v, line, evidence) => {
    if (!index.has(v.key)) {
      index.set(v.key, nodes.length)
      nodes.push({
        key: v.key,
        task: name,
        links: [],
        refs: {},
        title: v.title || v.key,
        line,
        evidence,
        decision: v.decision
      })
    } else if (v.title) {
      const n = nodes[index.get(v.key)]
      Object.assign(n, { title: v.title, decision: v.decision, line, evidence })
    }
    return index.get(v.key)
  }
  const connect = (from, to, label, line) => {
    edges.push({ from, to, label: tidy(label), line })
  }
  const parse = (s, line) => {
    if (!s || s.startsWith('%%') || /^(?:flowchart|graph)\s+/i.test(s)) return
    const tokens = s
      .replace(/\s*--\s+([^>|]+?)\s+-->/g, ' -->|$1|')
      .split(/\s*(?:-->|==>|-\.->)\s*(?:\|([^|]+)\|\s*)?/)
    const refs = tokens.filter((_, i) => !(i % 2)).map(ref)
    if (refs.some((x) => !x)) {
      unsupported.push(line)
      return
    }
    const ids = refs.map((v) => node(v, line, s))
    for (let i = 1; i < ids.length; i++) connect(ids[i - 1], ids[i], tokens[i * 2 - 1] || '', line)
  }
  return { data: { name, orientation, nodes, edges, unsupported }, parse, node, connect }
}
function extract(text) {
  const charts = [],
    simple = new Map()
  let title = '业务流程',
    inCode = false,
    pending = null
  for (const [index, raw] of text.split(/\r?\n/).entries()) {
    const s = raw.trim(),
      line = index + 1
    if (s.startsWith('```')) {
      inCode = !inCode
      pending = null
      if (inCode && /^```\s*mermaid\b/i.test(s)) {
        pending = createChart(title)
        charts.push(pending.data)
      }
      continue
    }
    if (inCode) {
      if (pending) {
        const dir = s.match(/^(?:flowchart|graph)\s+(TD|TB|LR|RL|BT)/i)
        if (dir) pending.data.orientation = { LR: 'RIGHT', RL: 'LEFT', BT: 'UP' }[dir[1]] || 'DOWN'
        for (const part of s.split(';')) pending.parse(part.trim(), line)
      }
      continue
    }
    if (/^#+\s/.test(s)) {
      title = s
        .replace(/^#+\s*/, '')
        .replace(/[*`]/g, '')
        .trim()
      continue
    }
    if (/调用顺序\s*[:：]/.test(s)) continue
    const declared = s.match(/^(?:[-+•]\s*|\d+[.、)]\s*)?(?:业务流程|流程|步骤|流程图)\s*[:：]\s*(.+)/)?.[1]
    const parts = (declared || s).split(/\s*(?:→|->|=>)\s*/).filter(Boolean)
    if (
      parts.length < 2 ||
      (!declared && (parts.length < 3 || parts.some((p) => p.length > 45 || /[，。！？|]/.test(p))))
    )
      continue
    if (!simple.has(title)) {
      const item = createChart(title)
      charts.push(item.data)
      simple.set(title, item)
    }
    const chart = simple.get(title)
    let previous
    for (const part of parts) {
      const m = part.match(/^(?:[【\[]([^】\]]+)[】\]]|[|]([^|]+)[|])?\s*(.+)$/)
      const label = tidy(m[3]),
        current = chart.node({ key: label, title: label, decision: /[?？]$/.test(label) }, line, s)
      if (previous !== undefined) chart.connect(previous, current, m[1] || m[2] || '', line)
      previous = current
    }
  }
  return charts.filter((c) => c.nodes.length || c.unsupported.length)
}
function width(text) {
  return Array.from(text).reduce((s, c) => s + (c.charCodeAt(0) < 128 ? 7.3 : 13.8), 0)
}
function wrap(text, max) {
  const lines = ['']
  for (const c of text) {
    if (width(lines.at(-1) + c) > max) lines.push('')
    lines[lines.length - 1] += c
  }
  return lines
}
async function layout(elk, chart) {
  const { nodes, edges } = chart
  for (const [i, n] of nodes.entries()) {
    n.start = !edges.some((e) => e.to === i)
    n.end = !edges.some((e) => e.from === i)
    n.decision = !!n.decision || edges.filter((e) => e.from === i && e.label).length > 1
    n.lines = wrap(n.title, 180)
    n.width = 212
    n.height = 48 + 19 * n.lines.length
  }
  if (nodes.length && !nodes.some((n) => n.start)) nodes[0].start = true
  // On a bidirectional pair preserve the document's forward order (submit then approve).
  // Otherwise let ELK resolve ordering conflicts, preferring the document on ties.
  const pairs = new Set(edges.map((e) => e.from + '-' + e.to))
  const bothWays = edges.some((e) => pairs.has(e.to + '-' + e.from))
  const graph = await elk.layout({
    id: 'process',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': chart.orientation,
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.spacing.nodeNode': '32',
      'elk.layered.spacing.nodeNodeBetweenLayers': '36',
      'elk.layered.spacing.edgeNodeBetweenLayers': '20',
      'elk.spacing.edgeNode': '20',
      'elk.spacing.edgeEdge': '16',
      'elk.padding': '[top=22,left=24,bottom=22,right=24]',
      'elk.layered.cycleBreaking.strategy': bothWays ? 'MODEL_ORDER' : 'GREEDY_MODEL_ORDER',
      'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES'
    },
    children: nodes.map(({ width, height }, i) => ({ id: 'n' + i, width, height })),
    edges: edges.map(({ from, to, label }, i) => {
      const lines = wrap(label, 148)
      return {
        id: 'e' + i,
        sources: ['n' + from],
        targets: ['n' + to],
        labels: label
          ? [
              {
                text: label,
                width: Math.ceil(Math.max(...lines.map(width))) + 18,
                height: 16 * lines.length + 8
              }
            ]
          : []
      }
    })
  })
  for (const p of graph.children) Object.assign(nodes[Number(p.id.slice(1))], { x: p.x, y: p.y })
  for (const e of graph.edges) {
    const edge = edges[Number(e.id.slice(1))]
    const s = e.sections[0]
    edge.points = [s.startPoint, ...(s.bendPoints || []), s.endPoint]
    const { x, y, width, height } = e.labels[0] || {}
    if (edge.label) edge.box = { x, y, width, height, lines: wrap(edge.label, 148) }
  }
  chart.width = graph.width
  chart.height = graph.height
}
export async function processCharts(text, items, limit) {
  const charts = extract(text)
  if (!charts.length) return []
  requireThat(
    charts.reduce((n, c) => n + c.nodes.length + c.edges.length, 0) <= 900,
    '流程图过大，请分章节导入'
  )
  const elk = new ELK()
  for (const chart of charts) {
    matchNodes(chart.nodes, items, limit)
    if (chart.nodes.length) await layout(elk, chart)
  }
  return charts
}

export function matchNodes(nodes, items, limit) {
  const used = new Set()
  for (const [i, c] of items.entries()) {
    const norm = (v) => v.toLowerCase().replace(/[\p{P}\s]+/gu, '')
    const query = norm(c.question)
    const scored = nodes
      .filter((n) => n.task === '业务流程' || c.task === n.task || c.path?.includes(n.task))
      .map((n) => {
        const title = norm(n.title)
        if (c.path?.at(-1) === n.title || title === query || n.title === c.title) return [n, 100, '原文匹配']
        if (title.length >= 2 && query.includes(title)) return [n, 90, '节点名称']
        const terms = title
          .replace(/^(确认|查询|查看|发起|开始|点击|填写|申请|选择|加入|添加|执行|进行|查|去)(?=.{2,})/, '')
          .replace(/(操作|流程|是否|进行)/g, '')
        if (terms.length >= 2 && query.includes(terms)) return [n, 80, '关键词「' + terms + '」']
        const words = [
          ...new Set(
            Array.from(title)
              .slice(1)
              .map((_, j) => title.slice(j, j + 2))
          )
        ]
        const overlap = words.filter((w) => query.includes(w))
        const score = overlap.length >= 2 ? Math.floor((76 * overlap.length) / words.length) : 0
        return [n, score, '相同词语「' + overlap.join('、') + '」']
      })
      .sort((a, b) => b[1] - a[1])
    const best = scored[0]
    if (!best || best[1] < 46 || best[1] === scored[1]?.[1]) continue
    used.add(i)
    const node = best[0]
    if (i >= limit) {
      node.omitted = (node.omitted || 0) + 1
      continue
    }
    node.links.push(i)
    ;(node.linkReasons ??= {})[i] = best[2] + (best[1] < 100 ? ' · 请核对' : '')
  }

  return used
}
