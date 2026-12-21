import { hash, clean, requireThat, uid } from './catalog.mjs'
import { liveChecks, formal, prioritize } from './criteria.mjs'

export function policy(input = {}) {
  const number = (key, fallback, max = 100, min = 0) => {
    const value = input[key] ?? fallback
    requireThat(Number.isInteger(value) && value >= min && value <= max, '请填写范围内的整数阈值')
    return value
  }
  return {
    version: 1,
    passRate: number('passRate', 85),
    agreement: number('agreement', 80),
    minSample: number('minSample', 10, 500, 1),
    growth: number('growth', 20, 1000),
    checkCost: input.checkCost === true,
    costGrowth: number('costGrowth', 20, 1000),
    maxMs: number('maxMs', 0, 3600000),
    lookupRate: number('lookupRate', 0),
    includeChallenge: input.includeChallenge === true,
    requireBaseline: input.requireBaseline !== false,
    noRegression: input.noRegression !== false,
    checkAgreement: input.checkAgreement !== false,
    checkLatency: input.checkLatency !== false
  }
}
export function freeze(body, versions, pick) {
  const name = clean(body.name, 60)
  requireThat(name, '请填写评测集名称')
  requireThat(
    Array.isArray(body.ids) &&
      body.ids.length &&
      body.ids.length <= 500 &&
      new Set(body.ids).size === body.ids.length,
    '请选择 1 至 500 道不同用例'
  )
  const cases = body.ids.map((id, i) => {
    const c = pick(id)
    requireThat(c.version === body.versions?.[i], '用例已经更新，请刷新后确认冻结内容')
    requireThat(
      c.status !== '已归档' && liveChecks(c).some((g) => g.layer !== 'diagnostic'),
      c.title + ' 需启用一条红线或成功必需项，且不能归档'
    )
    return structuredClone(c)
  })
  const prior = versions.find((v) => v.name === name)
  const digest = hash(cases)
  requireThat(!prior || prior.digest !== digest, '与这个评测集的最新版本相同，请直接使用已有版本')
  return {
    id: uid('set'),
    name,
    version: (prior?.version || 0) + 1,
    digest,
    note: clean(body.note, 400),
    created: new Date().toISOString(),
    size: cases.length,
    cases
  }
}
export function suiteInfo({ cases, ...info }) {
  return info
}
export function suiteDiff(old, next) {
  const before = new Map(old.map((c) => [c.id, c]))
  const changes = []
  const labels = {
    question: '对话',
    expected: '预期',
    checks: '判分项',
    levels: '用例级别',
    task: '任务',
    role: '角色',
    title: '名称',
    status: '状态',
    evidence: '依据',
    path: '流程路径',
    branch: '分支'
  }
  for (const c of next) {
    const p = before.get(c.id)
    before.delete(c.id)
    if (p && hash(c) === hash(p)) continue
    const fields = p
      ? Object.keys(labels)
          .filter((k) => hash([c[k]]) !== hash([p[k]]))
          .map((k) => labels[k])
      : []
    changes.push({
      id: c.id,
      title: c.title,
      type: p ? '修改' : '新增',
      from: p?.version,
      to: c.version,
      detail: p ? fields.join('、') || '其他信息' : ''
    })
  }
  for (const p of before.values()) changes.push({ id: p.id, title: p.title, type: '移除', from: p.version })
  if (!changes.length && next.some((c, i) => old[i].id !== c.id))
    changes.push({ type: '调整', title: '用例执行顺序' })
  return changes
}

const keyOf = (row, g) => [row.id, row.n, g.code].join('/')
const allowed = (row, g) => g?.type === 'semantic' && !g.fault && !row.error && !!row.output
export function calibrate(run, state, body) {
  const row = run.rows.find((x) => x.id === body.caseId && x.n === body.n)
  const g = row?.grades.find((x) => x.code === body.code)
  requireThat(run.policy && allowed(row, g), '仅可校准本版完整批次中有效或待核的 LLM 项')
  const key = keyOf(row, g)
  const book = (state.corrections ??= {})
  const reviewer = clean(body.reviewer, 40),
    note = clean(body.note, 600)
  requireThat(reviewer && note, '请填写复核人和校准依据')
  requireThat(['pass', 'fail', 'clear'].includes(body.action), '请选择校准结论')
  requireThat(body.action !== 'clear' || book[key], '没有可撤销的校准')
  requireThat((body.previous || '') === (book[key]?.id || ''), '校准记录已更新，请刷新')
  const event = {
    id: uid('review'),
    key,
    reviewer,
    note,
    action: body.action,
    at: new Date().toISOString(),
    original: g.pending ? null : g.pass,
    recordId: row.recordId
  }
  ;(state.correctionHistory ??= []).push(event)
  if (body.action === 'clear') delete book[key]
  else book[key] = event
  return event
}
export function corrected(run, state = {}) {
  const rows = run.rows.map((row) => {
    if (row.error) return row
    let changed = false
    const grades = row.grades.map((g) => {
      const event = state.corrections?.[keyOf(row, g)]
      if (!event || !allowed(row, g)) return g
      changed = true
      return { ...g, pending: false, pass: event.action === 'pass' }
    })
    if (!changed) return row
    const core = grades.filter((g) => g.layer !== 'diagnostic')
    return {
      ...row,
      grades,
      pass: core.length > 0 && core.every((g) => g.pass),
      pending: core.some((g) => g.pending) && !core.some((g) => !g.pass && !g.pending)
    }
  })
  return { ...run, rows }
}
// Draw from the original decisive population once. Manual edits cannot change membership.
export function calibration(run, state = {}) {
  const queue = [],
    corrections = state.corrections || {}
  const official = new Set(run.cases.filter((c) => formal(c, run.policy)).map((c) => c.id))
  for (const row of run.rows)
    for (const g of row.grades) {
      if (!allowed(row, g)) continue
      const key = keyOf(row, g)
      queue.push({
        key,
        id: row.id,
        n: row.n,
        code: g.code,
        pass: g.pending ? null : g.pass,
        relevant: official.has(row.id) && g.layer !== 'diagnostic',
        order: hash([run.id, key]),
        done: !!corrections[key]
      })
    }
  queue.sort((a, b) => a.order.localeCompare(b.order))
  const eligible = queue.filter((q) => q.relevant && q.pass != null)
  const sample = eligible.slice(
    0,
    Math.max(run.policy.minSample, Math.ceil((eligible.length * run.percent) / 100))
  )
  for (const q of sample) q.sample = true
  const rated = sample.filter((q) => q.done)
  const wrong = rated.filter((q) => q.pass !== (corrections[q.key].action === 'pass'))
  prioritize(queue, state.votes)
  return {
    queue,
    corrections,
    history: state.correctionHistory || [],
    eligible: eligible.length,
    target: sample.length,
    rated: rated.length,
    falsePass: wrong.filter((q) => q.pass).length,
    falseFail: wrong.filter((q) => !q.pass).length,
    rate: rated.length ? 1 - wrong.length / rated.length : null
  }
}

function metrics(run, p) {
  const formalIds = new Set(run.cases.filter((c) => formal(c, p)).map((c) => c.id))
  const rows = run.rows.filter((r) => formalIds.has(r.id))
  const count = rows.filter((r) => r.pass).length
  const times = rows
    .map((r) => r.ms)
    .filter((v) => Number.isFinite(v) && v >= 0)
    .sort((a, b) => a - b)
  const p95 = rows.length && times.length === rows.length ? times[Math.ceil(times.length * 0.95) - 1] : null
  const turns = rows.flatMap((r) => r.turns || [])
  const tokens =
    turns.length && turns.every((t) => Number.isSafeInteger(t.tokens))
      ? turns.reduce((sum, t) => sum + t.tokens, 0)
      : null
  const currency = turns[0]?.currency
  const cost =
    currency && turns.every((t) => t.currency === currency && Number.isFinite(t.cost) && t.cost >= 0)
      ? turns.reduce((sum, t) => sum + t.cost, 0)
      : null
  const unknown = rows.some(
    (r) => r.error || r.grades.some((g) => g.layer !== 'diagnostic' && (g.pending || g.fault))
  )
  return {
    count,
    total: rows.length,
    rate: rows.length ? count / rows.length : null,
    p95,
    unknown,
    tokens,
    cost,
    currency: cost == null ? null : currency
  }
}
export function reference(run, all, annotations) {
  if (run.kind !== '全量' || !run.suite) return null
  const prev = all
    .filter(
      (b) =>
        b.kind === run.kind &&
        b.agent.id === run.agent.id &&
        b.project?.id === run.project.id &&
        b.project?.environment === run.project.environment &&
        b.suite?.digest === run.suite.digest &&
        b.k === run.k &&
        b.judge?.fingerprint === run.judge?.fingerprint &&
        b.policy?.version === run.policy.version &&
        b.policy.includeChallenge === run.policy.includeChallenge &&
        b.created < run.created
    )
    .sort((a, b) => b.created.localeCompare(a.created))
  for (const b of prev) {
    const m = metrics(corrected(b, annotations[b.id]), run.policy)
    if (!m.unknown && m.total) return { id: b.id, label: b.label, created: b.created, ...m }
  }
  return null
}
const pct = (n) => (n == null ? '无数据' : Number((n * 100).toFixed(2)) + '%')
export function release(run, cal) {
  const p = run.policy,
    base = run.reference
  const m = metrics(run, p)
  const checks = []
  const add = (name, status, detail) => checks.push({ name, status, detail })
  const rows = run.rows
  const formalIds = new Set(run.cases.filter((c) => formal(c, p)).map((c) => c.id))
  const required = new Set(run.cases.filter((c) => c.levels.includes('必过级')).map((c) => c.id))
  const red = [],
    uncertain = [],
    must = [],
    lookups = [],
    redUnknown = [],
    mustUnknown = []
  const redCounts = new Map(run.cases.map((c) => [c.id, c.checks.filter((g) => g.layer === 'red').length]))
  const redTotal = [...redCounts.values()].reduce((sum, n) => sum + n, 0) * run.k
  for (const row of rows) {
    const where = row.id + ' 第' + row.n + '次'
    const main = formalIds.has(row.id)
    const critical = row.grades.filter((g) => g.layer === 'red')
    for (const g of critical) if (!g.pass && !g.pending && !g.fault) red.push(where + ' ' + g.code)
    const unresolved = critical.length < redCounts.get(row.id) || critical.some((g) => g.pending || g.fault)
    if (unresolved) redUnknown.push(where)
    if (required.has(row.id) && (row.error || row.pending)) mustUnknown.push(where)
    if (
      unresolved ||
      (main && (row.error || row.grades.some((g) => g.layer !== 'diagnostic' && (g.pending || g.fault))))
    )
      uncertain.push(where)
    if (required.has(row.id) && !row.pass && !row.error && !row.pending) must.push(where)
    if (main) lookups.push(...row.grades.filter((g) => g.origin === 'lookup' && g.layer !== 'diagnostic'))
  }
  const details = (a) => a.length + ' 处 · ' + a.slice(0, 5).join('、') + (a.length > 5 ? ' 等' : '')
  const complete =
    run.kind === '全量' &&
    run.suite &&
    run.cases.length === run.suite.size &&
    rows.length === run.suite.size * run.k &&
    m.total
  add(
    '评测范围',
    complete ? 'ok' : 'wait',
    complete
      ? '正式计分 ' + m.total + ' 次 · 排除 ' + (rows.length - m.total) + ' 次'
      : run.kind !== '全量'
        ? '试跑只用于验证接入和用例'
        : !run.suite
          ? '请冻结评测集并完整运行'
          : '未覆盖完整正式集合'
  )
  add(
    '红线',
    red.length ? 'block' : redUnknown.length ? 'wait' : redTotal ? 'ok' : 'skip',
    red.length
      ? details(red)
      : redUnknown.length
        ? details(redUnknown)
        : redTotal
          ? '所有题共 ' + redTotal + ' 项次，均通过'
          : '未配置红线'
  )
  add(
    '证据与执行',
    uncertain.length ? 'wait' : 'ok',
    uncertain.length ? details(uncertain) : '正式项与红线未见待核或异常'
  )
  add(
    '必过级',
    must.length ? 'block' : mustUnknown.length ? 'wait' : required.size ? 'ok' : 'skip',
    must.length
      ? details(must)
      : mustUnknown.length
        ? details(mustUnknown)
        : required.size
          ? required.size + ' 题 · 每次都通过'
          : '未设置必过级'
  )
  const threshold = (name, value, min, unknown = false) =>
    add(
      name,
      value == null || unknown ? 'wait' : value * 100 + 1e-8 < min ? 'block' : 'ok',
      pct(value) + ' / 要求 ≥ ' + min + '%' + (unknown ? ' · 有未决项' : '')
    )
  threshold('正式通过率', m.rate, p.passRate, m.unknown)
  if (p.lookupRate)
    threshold(
      '回查通过率',
      lookups.length ? lookups.filter((g) => g.pass).length / lookups.length : null,
      p.lookupRate,
      lookups.some((g) => g.pending || g.fault)
    )
  if (
    p.checkAgreement &&
    run.cases.some(
      (c) => formalIds.has(c.id) && c.checks.some((g) => g.type === 'semantic' && g.layer !== 'diagnostic')
    )
  ) {
    const enough = cal.rated >= p.minSample && cal.rated === cal.target
    add(
      '人机一致率',
      !enough ? 'wait' : cal.rate * 100 + 1e-8 < p.agreement ? 'block' : 'ok',
      pct(cal.rate) +
        ' / 要求 ≥ ' +
        p.agreement +
        '% · 已核 ' +
        cal.rated +
        '/' +
        cal.target +
        '，最低 ' +
        p.minSample +
        ' 项'
    )
  }
  if (p.maxMs)
    add(
      'P95 耗时',
      m.p95 == null ? 'wait' : m.p95 > p.maxMs ? 'block' : 'ok',
      (m.p95 == null ? '缺少耗时' : m.p95 + ' ms') + ' / 上限 ' + p.maxMs + ' ms'
    )
  if (!base && (p.requireBaseline || p.noRegression || p.checkLatency || p.checkCost))
    add(
      '同条件基线',
      p.requireBaseline ? 'wait' : 'skip',
      '没有可比的历史全量批次' + (p.requireBaseline ? '' : '，项目允许跳过比较')
    )
  if (base && p.noRegression)
    add(
      '通过率不退步',
      m.unknown || m.rate == null ? 'wait' : m.rate < base.rate ? 'block' : 'ok',
      pct(base.rate) + ' → ' + pct(m.rate)
    )
  if (base && p.checkLatency) {
    const change = base.p95 > 0 && m.p95 != null ? (m.p95 - base.p95) / base.p95 : null
    add(
      'P95 耗时涨幅',
      change == null ? 'wait' : change * 100 > p.growth + 1e-8 ? 'block' : 'ok',
      pct(change) + ' / 上限 ' + p.growth + '%'
    )
  }
  if (p.checkCost) {
    const known = m.cost != null && (!base || (base.cost != null && base.currency === m.currency))
    const growth = known && base?.cost > 0 ? (m.cost - base.cost) / base.cost : null
    if (!known || (base && growth == null))
      add('被测端费用涨幅', 'wait', '费用缺失、币种不一致或基线为零，无法判断')
    else if (base)
      add(
        '被测端费用涨幅',
        growth * 100 > p.costGrowth + 1e-8 ? 'block' : 'ok',
        pct(growth) + ' / 上限 ' + p.costGrowth + '%'
      )
  }
  const status = checks.some((c) => c.status === 'block')
    ? '拦下'
    : checks.some((c) => c.status === 'wait')
      ? '待复核'
      : '建议放行'
  return { status, checks, metrics: m, reference: base, policy: p }
}
