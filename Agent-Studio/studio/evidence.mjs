// Shared by the editor and server. Only declared fields are retained in reports.
export const operators = {
  equal: '等于',
  notEqual: '不等于',
  contains: '包含',
  gt: '大于',
  gte: '大于等于',
  lt: '小于',
  lte: '小于等于',
  nonempty: '非空',
  empty: '为空',
  present: '字段存在'
}
const sensitive =
  /secret|password|cookie|authorization|api.?key|token|credential|private.?key|^__|^prototype$|^constructor$/i
export const privateDetail = (key) =>
  /^(?:auth|passphrase|session[_-]?id|confirm[_-]?card[_-]?id|access[_-]?key|signature|nonce|银行卡号|身份证号|密钥|密码|验证码)$/i.test(
    key
  )
export const detailPath = (path) => validPath(path) && !path.split('.').some(privateDetail)
export const validPath = (path) =>
  typeof path === 'string' &&
  path.length <= 160 &&
  path.split('.').every((k) => /^[\w\u3400-\u9fff-]+$/.test(k) && !sensitive.test(k))
export function readField(obj, path) {
  if (!validPath(path)) return
  for (const k of path.split('.')) {
    if (obj === null || typeof obj !== 'object' || !Object.hasOwn(obj, k)) return
    obj = obj[k]
  }
  return obj
}
export const fieldTitle = (r) =>
  (r.origin === 'lookup' ? '只读回查' : '接口响应') +
  ' · ' +
  (r.path ? r.path + ' ' + operators[r.op] + (r.value ? ' ' + r.value : '') : '待配置字段')
const empty = (v) =>
  v == null || v === '' || (Array.isArray(v) ? !v.length : typeof v === 'object' && !Object.keys(v).length)
function matches(actual, rule) {
  const { op, value } = rule
  if (op === 'present') return true
  if (op === 'empty') return empty(actual)
  if (op === 'nonempty') return !empty(actual)
  let expected = value
  try {
    expected = JSON.parse(value)
  } catch {}
  if (op === 'contains')
    return typeof actual === 'string'
      ? actual.includes(String(expected))
      : Array.isArray(actual) && actual.some((x) => x === expected)
  if (op === 'equal' || op === 'notEqual') {
    if (typeof actual === 'object' && actual !== null) throw Error('请指定可比较的具体字段，数组可用 .length')
    if (typeof actual !== typeof expected) return false
    return op === 'equal' ? actual === expected : actual !== expected
  }
  if (!Number.isFinite(actual)) return false
  const num = Number(value)
  return { gt: actual > num, gte: actual >= num, lt: actual < num, lte: actual <= num }[op] === true
}
export function inspectField(rule, data, turn, secrets = []) {
  const expected = fieldTitle(rule),
    start = '第 ' + turn + ' 轮 · ' + expected
  if (!rule.path) return { status: 'pending', proof: start + '，尚未指定业务证据' }
  const actual = readField(data, rule.path)
  if (actual === undefined) return { status: 'pending', proof: start + '，未取得该字段' }
  const display = Array.isArray(actual)
    ? '数组，长度 ' + actual.length
    : typeof actual === 'object' && actual !== null
      ? '对象，' + Object.keys(actual).length + ' 个字段'
      : JSON.stringify(actual)
  let value = display
  for (const secret of secrets) if (secret) value = value.replaceAll(secret, '[已隐藏]')
  value = value.replace(/\b(?:sk-|Bearer )[\w-]+/gi, '[已隐藏]')
  try {
    const pass = matches(actual, rule)
    return {
      status: pass ? 'pass' : 'fail',
      proof: start + ' · 实际 ' + value.slice(0, 420),
      observed:
        '第 ' +
        turn +
        ' 轮 · ' +
        (rule.origin === 'lookup' ? '只读回查 ' : '接口响应 ') +
        rule.path +
        ' = ' +
        value.slice(0, 420) +
        (value.length > 420 ? '（节选）' : '')
    }
  } catch (e) {
    return { status: 'pending', proof: start + '，' + e.message }
  }
}
