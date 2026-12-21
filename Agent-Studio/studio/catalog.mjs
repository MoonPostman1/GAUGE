import { layers, toolNames } from './criteria.mjs'
import { parseTool } from './trace.mjs'
import { createHash, randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import { operators, validPath, detailPath } from './evidence.mjs'

export const root = resolve(import.meta.dirname, '..')
export const levels = ['黄金级', '必过级', '错题级', '挑战级']
export const typeNames = {
  include: '含有文字',
  exclude: '不含文字',
  field: '业务字段核验',
  ...toolNames,
  semantic: '模型理解含义'
}
export const hash = (v) =>
  createHash('sha256')
    .update(typeof v === 'string' ? v : JSON.stringify(v))
    .digest('hex')
    .slice(0, 24)
export const uid = (prefix) => prefix + '-' + randomUUID().replaceAll('-', '').slice(0, 16)
export const clean = (v, n = 500) => (typeof v === 'string' ? v.trim().slice(0, n) : '')
export function requireThat(ok, message) {
  if (!ok) throw Error(message)
}
function safeCheck(r, n) {
  const { type } = r
  requireThat(Object.hasOwn(typeNames, type), '不支持的检查方式')
  const turn = Number(r.turn || 0)
  requireThat(Number.isInteger(turn) && turn >= 0 && turn <= n, '检查指定了不存在的对话轮次')
  const value = clean(r.value, 901)
  requireThat(value.length <= 900, '每条检查内容最多 900 字')
  if (type !== 'field') requireThat(value, '请填写检查内容')
  const check = { type, turn, value, label: clean(r.label, 140) || typeNames[type] }
  if (type === 'semantic') {
    if (r.history === true) {
      requireThat(turn > 1, '跨轮判分请指定第 2 轮或以后的轮次')
      check.history = true
    }
    const path = clean(r.businessPath, 161)
    if (path) {
      requireThat(detailPath(path), '业务明细路径无效，请使用点号分隔，避免敏感字段')
      check.businessPath = path
    }
  }
  requireThat(r.layer == null || Object.hasOwn(layers, r.layer), '判分级别无效')
  if (r.layer && r.layer !== 'required') check.layer = r.layer
  if (Object.hasOwn(toolNames, type)) parseTool(check)
  if (type === 'field') {
    const path = clean(r.path, 161),
      origin = r.origin || 'response',
      op = r.op || 'equal'
    requireThat(['response', 'lookup'].includes(origin) && Object.hasOwn(operators, op), '核验来源或条件无效')
    requireThat(!path || validPath(path), '字段路径请使用点号和数组下标，不得提取密钥或令牌')
    if (path && !['present', 'nonempty', 'empty'].includes(op)) requireThat(value, '请填写业务字段预期值')
    if (path && ['gt', 'gte', 'lt', 'lte'].includes(op))
      requireThat(Number.isFinite(Number(value)), '范围比较需要数值')
    Object.assign(check, { origin, path, op, label: typeNames.field })
  }
  if (r.enabled === false) check.enabled = false
  if (clean(r.basis)) check.basis = clean(r.basis, 400)
  if (clean(r.name)) check.name = clean(r.name, 120)
  return check
}
export function validate(input, previous) {
  requireThat(input && typeof input === 'object', '缺少用例')
  const title = clean(input.title, 96),
    task = clean(input.task, 60)
  requireThat(title && task, '请填写用例名和任务')
  const tags = levels.filter((l) => Array.isArray(input.levels) && input.levels.includes(l))
  requireThat(tags.length, '至少选择一个级别')
  const status = input.status || '草稿'
  requireThat(['草稿', '在用', '已归档'].includes(status), '状态无效')
  const lines = clean(input.question, 18013)
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)
  const expected = clean(input.expected, 4000)
  requireThat(lines.length && expected, '需要填写用户原话和预期表现')
  requireThat(
    lines.length <= 12 && lines.every((l) => l.length <= 1500),
    '每题最多 12 轮，每轮不超过 1500 字'
  )
  const checks = input.checks
  requireThat(Array.isArray(checks) && checks.length && checks.length <= 32, '每题需保留 1 到 32 条判分项')
  return {
    id: previous?.id || uid('C'),
    title,
    task,
    kind: 'custom',
    version: (previous?.version || 0) + 1,
    levels: tags,
    status,
    owner: clean(input.owner, 40),
    memo: clean(input.memo, 1200),
    updated: new Date().toISOString(),
    source: previous?.source || clean(input.source, 260) || '手动创建',
    group: previous?.group || '项目用例',
    role: clean(input.role, 64),
    branch: clean(input.branch, 64),
    revision: clean(previous?.revision || input.revision, 50),
    evidence: clean(previous?.evidence || input.evidence, 1600),
    path: Array.isArray(input.path) ? input.path.slice(0, 6).map((x) => clean(x, 80)) : [],
    parent: clean(previous?.parent || input.parent, 70),
    question: lines.join('\n'),
    expected,
    steps: lines,
    checks: checks.map((c) => safeCheck(c, lines.length))
  }
}
const signature = (r) => [
  r.type,
  r.turn || 0,
  r.value,
  r.path,
  r.origin,
  r.op,
  r.enabled !== false,
  r.layer || 'required',
  ...(r.history || r.businessPath ? [!!r.history, r.businessPath || ''] : [])
]
export const fingerprint = (c) => hash([c.task, c.role, c.question, c.expected, c.checks.map(signature)])
export const toTestId = (c) => hash([fingerprint(c), c.checks.map((r) => [r.name, r.basis])])
