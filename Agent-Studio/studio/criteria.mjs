// Stable per-judge numbering. A disabled check retains its own slot.
export const liveChecks = (c) => c.checks.filter((r) => r.enabled !== false)
export function numberChecks(checks) {
  let r = 0,
    m = 0
  return checks.map((rule) => {
    const semantic = rule.type === 'semantic'
    const code = (semantic ? 'M' : 'R') + String(semantic ? ++m : ++r).padStart(2, '0')
    return { ...rule, code }
  })
}
export function forRun(c) {
  if (c.omittedChecks) return c
  const rules = numberChecks(c.checks)
  return {
    ...c,
    checks: rules.filter((x) => x.enabled !== false),
    omittedChecks: rules.filter((x) => x.enabled === false)
  }
}
export function counts(checks) {
  const active = checks.filter((r) => r.enabled !== false)
  const llm = active.filter((r) => r.type === 'semantic').length
  return { llm, rules: active.length - llm, off: checks.length - active.length }
}

// Preserve quoted examples when separating the independent requirements.
export function segments(s) {
  const chunks = []
  let part = '',
    quote = ''
  const close = { '“': '”', '「': '」', '『': '』', '"': '"' }
  for (const ch of s) {
    if (!quote && /[；;。\n]/.test(ch)) {
      if (part.trim()) chunks.push(part.trim())
      part = ''
      continue
    }
    if (quote === ch) quote = ''
    else if (!quote && close[ch]) quote = close[ch]
    part += ch
  }
  if (part.trim()) chunks.push(part.trim())
  return chunks
}

export const layers = { red: '红线', required: '成功必需', diagnostic: '质量诊断' }
export const layerOf = (r) => layers[r.layer] || layers.required
export const toolNames = {
  toolUsed: '必须调用工具',
  toolForbidden: '禁止调用工具',
  toolArgs: '工具参数',
  toolSequence: '调用顺序',
  toolCount: '调用次数'
}
export const toolHints = {
  toolUsed: '填写一个工具名，如 lookup',
  toolForbidden: '填写一个工具名，如 delete_order',
  toolArgs: '如 create_order {"qty":2}，至少一次匹配指定字段及类型',
  toolSequence: '如 lookup → create_order，允许中间调用其他工具',
  toolCount: '如 create_order <= 1，支持 =、>=、<、>、<='
}

export const formal = (c, p) =>
  p.includeChallenge || !c.levels.includes('挑战级') || c.levels.includes('必过级')

export function rowVerdict(row) {
  return row.error ? row.errorKind || '执行异常' : row.pending ? '证据待核' : row.pass ? '通过' : '业务未过'
}

export function prioritize(queue, votes) {
  for (const q of queue) q.flagged = votes?.[q.key]?.vote === 'down'
  const priority = (q) => (q.done ? 5 : q.pass == null ? 0 : q.flagged ? 1 : !q.pass ? 2 : q.sample ? 3 : 4)
  queue.sort((a, b) => priority(a) - priority(b) || a.order.localeCompare(b.order))
}
