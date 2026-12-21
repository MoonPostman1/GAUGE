import { readField, validPath, privateDetail } from './evidence.mjs'
import { toolHints } from './criteria.mjs'

const nameOK = (s) => typeof s === 'string' && /^[\p{L}\p{N}_./:-]{1,128}$/u.test(s)
const object = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
function decode(v) {
  if (typeof v !== 'string') return v
  try {
    return JSON.parse(v)
  } catch {
    return undefined
  }
}
export function parseTool({ type, value }) {
  const [name] = value.split(/\s/)
  if (type === 'toolSequence') {
    const names = value.split(/\s*(?:→|->|,|，)\s*/)
    if (names.length >= 2 && names.every(nameOK)) return { names }
  } else if (nameOK(name)) {
    if (type === 'toolArgs') {
      const args = decode(value.slice(name.length))
      if (object(args) && Object.keys(args).length) return { name, args }
    } else if (type === 'toolCount') {
      const m = /^([<>]=?|=)\s*(\d{1,5})$/.exec(value.slice(name.length).trim())
      if (m) return { name, op: m[1], count: Number(m[2]) }
    } else if (value === name) return { name }
  }
  throw Error(toolHints[type])
}
const hidden = '[已隐藏]'
function protect(value, secrets) {
  let text = value.replace(/\b(?:sk-|app-|Bearer )[\w-]+/gi, hidden)
  for (const k of secrets) if (k) text = text.replaceAll(k, hidden)
  return text
}
export function mask(x, secrets, depth = 0) {
  if (depth > 10) return hidden
  if (typeof x === 'string') {
    if (x.length > 1500 || /(?:token|password|api.?key|authorization|secret)["']?\s*[:=]/i.test(x))
      return hidden
    return protect(x, secrets)
  }
  if (Array.isArray(x)) return x.map((v) => mask(v, secrets, depth + 1))
  if (!object(x)) return x
  return Object.fromEntries(
    Object.entries(x).map(([k, v]) => [
      protect(k, secrets),
      validPath(k) && !privateDetail(k) ? mask(v, secrets, depth + 1) : hidden
    ])
  )
}
// Only inspect a declared trace, never infer tool use from the assistant's prose.
export function traceOf(a, data, turn, offset, secrets = []) {
  const choice = data?.choices?.[0]
  const raw = a.tracePath
    ? readField(data, a.tracePath)
    : a.type === 'openai'
      ? (choice?.message?.tool_calls ?? (choice?.finish_reason === 'stop' ? [] : undefined))
      : (data?.tool_calls ?? data?.tools ?? data?.data?.outputs?.tool_calls ?? data?.outputs?.tool_calls)
  const items = decode(raw)
  if (!Array.isArray(items) || items.length > 100 || data?.trace_complete === false)
    return { complete: false, calls: [], warning: '未返回可核验的完整调用数组' }
  const calls = []
  for (const item of items) {
    const fn = item?.function || item
    const name = typeof fn === 'string' ? fn : (fn?.name ?? fn?.tool)
    if (!nameOK(name) || protect(name, secrets) !== name)
      return { complete: false, calls, warning: '调用名称缺失或无效' }
    const input = decode(fn.arguments ?? fn.args ?? fn.input ?? fn.tool_input ?? fn.parameters)
    const args = object(input) && JSON.stringify(input).length <= 6000 ? mask(input, secrets) : undefined
    const status = ['success', 'succeeded', 'failed', 'error'].includes(item.status) ? item.status : undefined
    calls.push({ id: 'T' + (offset + calls.length + 1), turn, name, args, status })
  }
  return { complete: true, calls }
}
function subset(actual, expected) {
  if (actual === hidden) return null
  if (Array.isArray(expected) && (!Array.isArray(actual) || actual.length !== expected.length)) return false
  if (object(expected) && !object(actual)) return false
  if (!object(expected) && !Array.isArray(expected)) return actual === expected
  const matched = Object.entries(expected).map(([k, v]) => Object.hasOwn(actual, k) && subset(actual[k], v))
  return matched.includes(false) ? false : matched.includes(null) ? null : true
}
export function inspectTool(rule, turns) {
  const selected = turns.filter((t, i) => !rule.turn || rule.turn === i + 1)
  const pending = (proof) => ({ status: 'pending', proof })
  if (!selected.length || selected.some((t) => !t.trace?.complete))
    return pending('工具轨迹缺失或不完整，不能据此判定是否调用')
  const calls = selected.flatMap((t) => t.trace.calls)
  const { name, names, args, op, count } = parseTool(rule)
  const hits = calls.filter((t) => t.name === name)
  const n = hits.length
  let pass,
    proof = name + ' 调用 ' + n + ' 次' + (n ? ' · ' + hits.map((t) => t.id).join('、') : '')
  if (rule.type === 'toolSequence') {
    let pos = 0
    for (const item of calls) if (names[pos] === item.name) pos++
    pass = pos === names.length
    proof = calls.map((t) => t.id + ' ' + t.name).join(' → ') || '未调用任何工具'
  } else if (rule.type === 'toolArgs') {
    const matches = hits.map((t) => (t.args ? subset(t.args, args) : null))
    pass = matches.includes(true)
    if (!pass && matches.includes(null)) return pending(proof + ' · 参数缺失、已脱敏或无法解析')
    proof += pass ? ' · 参数匹配 ' + hits[matches.indexOf(true)].id : ' · 无匹配参数'
  } else if (rule.type === 'toolCount') {
    pass = { '=': n === count, '>': n > count, '>=': n >= count, '<': n < count, '<=': n <= count }[op]
  } else pass = rule.type === 'toolUsed' ? n > 0 : n === 0
  return { status: pass ? 'pass' : 'fail', proof: proof.slice(0, 950) }
}
