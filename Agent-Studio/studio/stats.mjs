import { sources, supportGap } from './grade.mjs'
import { corrected, calibration, release } from './policy.mjs'
import { hash, requireThat, fingerprint } from './catalog.mjs'
const list = (v) => (Array.isArray(v) ? v : [])
const clean = (v, n = 500) =>
  String(v ?? '')
    .replace(/\b(?:sk-|Bearer )[\w-]+/gi, '[已隐藏]')
    .slice(0, n)
export function normalize(raw, job, partial = false) {
  const id = raw.evalId
  const results = raw.results.results
  const cases = job.cases.map((c) => ({
    ...c,
    key: fingerprint(c),
    visibleKey: hash([c.question, c.checks.map((x) => x.label)])
  }))
  const seen = new Set()
  const rows = results
    .map((r) => {
      const key = r.vars.case_id,
        c = cases.find((c) => c.id === key)
      const n = (r.repeatIndex ?? r.testIdx % job.k) + 1
      requireThat(c && n > 0 && n <= job.k && !seen.has(key + '-' + n), 'Promptfoo 返回的题号或次数异常')
      seen.add(key + '-' + n)
      const grades = list(r.gradingResult?.componentResults).map((g, i) => {
        const check = g.assertion?.metric?.split(' ')[1] || '未知'
        const rule = c.checks.find((r) => r.code === check)
        requireThat(rule && rule.code === c.checks[i]?.code, '判分项与本批快照不一致')
        const observation = r.response?.metadata?.observations?.[check]
        if ((rule.type === 'field' || rule.type.startsWith('tool')) && g.pass === true)
          requireThat(observation?.status === 'pass', '业务核验缺少通过依据')
        const reviews = list(g.metadata?.reviews)
        const semantic = job.policy && rule.type === 'semantic'
        const missingRecord = semantic && !reviews.length
        const unverified =
          semantic &&
          !missingRecord &&
          !g.metadata?.pending &&
          !g.metadata?.fault &&
          (() => {
            const facts = sources(r.response?.metadata || {}, rule.turn, rule)
            return (
              reviews.length !== (g.pass ? 1 : 2) ||
              reviews.some(
                (v) =>
                  v.pass !== g.pass ||
                  !v.reason ||
                  !list(v.refs).length ||
                  supportGap(
                    rule,
                    v.refs.map((ref) => ref.id)
                  ) ||
                  v.refs.some(
                    (ref) => !Object.hasOwn(facts, ref.id) || facts[ref.id].slice(0, 500) !== ref.text
                  )
              )
            )
          })()
        const pending = observation?.status === 'pending' || !!g.metadata?.pending || !!unverified
        const reason = unverified
          ? '待核实 · 裁判引用与留存证据不符'
          : missingRecord
            ? '判分服务异常 · 缺少裁判记录 · ' + clean(g.reason)
            : clean(g.reason)
        const fault =
          !!missingRecord ||
          observation?.status === 'error' ||
          !!g.metadata?.fault ||
          (!pending &&
            !g.pass &&
            !/^(语义判断|未满足) · /.test(reason) &&
            /判分服务|判分结果格式|判分标准或|评审轮次不完整|Custom function threw|Error evaluating|Assertion error|javascript assertion failed|Exception:|^Error:|无法连接|timed out/i.test(
              reason
            ))
        return {
          code: check,
          layer: rule.layer || 'required',
          reviews,
          label: rule?.label || check,
          type: rule?.type,
          name: rule?.name,
          basis: rule?.basis,
          proof: clean(r.response?.metadata?.proof?.[check], 1000),
          value: rule?.value,
          turn: rule?.turn,
          history: rule?.history,
          businessPath: rule?.businessPath,
          rubric: rule?.type === 'semantic' ? rule.value : undefined,
          pass: g.pass === true && !pending && !fault,
          reason,
          fault,
          pending,
          origin: rule.origin,
          path: rule.path,
          op: rule.op
        }
      })
      const core = grades.filter((g) => g.layer !== 'diagnostic')
      const error =
        r.failureReason === 2 ||
        !!r.response?.error ||
        !!r.response?.metadata?.degraded ||
        grades.length !== c.checks.length ||
        core.some((g) => g.fault)
      const pass = r.success === true && core.length > 0 && !error && core.every((x) => x.pass)
      const pending = !error && core.some((g) => g.pending) && !core.some((g) => !g.pass && !g.pending)
      const fault = core.find((g) => g.fault && g.type === 'semantic') || core.find((g) => g.fault)
      const errorKind = !error
        ? undefined
        : fault?.type === 'semantic'
          ? '裁判异常'
          : fault?.origin === 'lookup'
            ? '回查异常'
            : '执行异常'
      return {
        id: key,
        n,
        index: r.testIdx,
        recordId: r.id,
        pending,
        recorded: r.recorded,
        pass,
        error,
        errorKind,
        grades,
        partialGrade: !!(
          error &&
          r.failureReason !== 2 &&
          !r.response?.error &&
          !r.response?.metadata?.degraded &&
          grades.length === c.checks.length &&
          grades.some((g) => g.fault)
        ),
        messages: list(r.response?.metadata?.messages),
        ms: r.latencyMs,
        output: clean(r.response?.output, 100000),
        turns: list(r.response?.metadata?.turns),
        steps: list(r.response?.metadata?.steps),
        alert: error
          ? clean(fault?.reason || r.response?.error || r.error || '执行中断或检查不完整', 250)
          : ''
      }
    })
    .sort(
      (a, b) => cases.findIndex((x) => x.id === a.id) - cases.findIndex((x) => x.id === b.id) || a.n - b.n
    )
  requireThat(
    cases.length > 0 && Number.isInteger(job.k) && (partial || rows.length === cases.length * job.k),
    '结果不完整，不纳入比较'
  )
  return { ...job, cases, rows, evalId: id }
}
export function sample(run, percent, seed = run.id) {
  requireThat(Number.isFinite(percent) && percent >= 0 && percent <= 100, '抽查比例需在 0 至 100 之间')
  return {
    percent,
    seed,
    ids: run.cases
      .map((c) => c.id)
      .sort((a, b) => hash([seed, a]).localeCompare(hash([seed, b])))
      .slice(0, Math.ceil((run.cases.length * percent) / 100))
  }
}
export function score(run, ids) {
  const rows = ids ? run.rows.filter((r) => ids.includes(r.id)) : run.rows
  const recorded = rows.flatMap((r) => r.grades)
  const grades = recorded.filter((g) => !g.fault)
  const tally = (fn) => {
    const items = recorded.filter(fn)
    return [items.filter((g) => g.pass).length, items.length]
  }
  const cases = ids ? run.cases.filter((c) => ids.includes(c.id)) : run.cases
  const count = rows.filter((r) => r.pass).length
  const good = cases.map((c) => rows.filter((r) => r.id === c.id && r.pass).length)
  const required = cases.filter((c) => c.levels.includes('必过级'))
  const failed = (r) => !r.pass && !r.error && !r.pending
  const requiredIds = (test) =>
    required.filter((c) => rows.some((r) => r.id === c.id && test(r))).map((c) => c.id)
  const blocked = requiredIds(failed)
  const unresolved = requiredIds((r) => r.error || r.pending).filter((id) => !blocked.includes(id))
  const g = (kind) => {
    const items = grades.filter((x) => x.code.startsWith(kind))
    return [items.filter((x) => x.pass).length, items.length]
  }
  return {
    count,
    total: rows.length,
    size: cases.length,
    rate: rows.length ? count / rows.length : null,
    errors: rows.filter((r) => r.error).length,
    failed: rows.filter(failed).length,
    judgeErrors: rows.filter((r) => r.errorKind === '裁判异常').length,
    lookupErrors: rows.filter((r) => r.errorKind === '回查异常').length,
    executionErrors: rows.filter((r) => r.error && (!r.errorKind || r.errorKind === '执行异常')).length,
    judgeFaults: recorded.filter((g) => g.type === 'semantic' && g.fault).length,
    judgePending: recorded.filter((g) => g.type === 'semantic' && g.pending).length,
    retries: recorded
      .flatMap((g) => g.reviews || [])
      .reduce((n, v) => n + Math.max(0, (v.attempts?.length || 1) - 1), 0),
    pending: rows.filter((r) => r.pending).length,
    evidence: recorded.filter((g) => g.type === 'field').length,
    textChecks: tally((g) => g.type === 'include' || g.type === 'exclude'),
    responseChecks: tally((g) => g.type === 'field' && g.origin === 'response'),
    lookupChecks: tally((g) => g.type === 'field' && g.origin === 'lookup'),
    missing: grades.filter((g) => g.type === 'field' && g.pending).length,
    tools: tally((g) => g.type?.startsWith('tool')),
    diagnostic: tally((g) => g.layer === 'diagnostic'),
    red: tally((g) => g.layer === 'red'),
    first: rows.filter((r) => r.n === 1 && r.pass).length,
    any: good.filter(Boolean).length,
    all: good.filter((n) => n === run.k).length,
    checks: grades.length,
    ok: grades.filter((x) => x.pass).length,
    rule: g('R'),
    semantic: g('M'),
    blocked,
    unresolved,
    required: required.length
  }
}
export function issuesOf(run, reviews = {}) {
  const issues = new Map()
  for (const row of run.rows) {
    const { id, n } = row,
      c = run.cases.find((x) => x.id === id)
    const put = (code, title, category, why, fix) => {
      const k = [id, code, title, category].join('|')
      const entry = issues.get(k) || { id, task: c.task, title, code, category, fix, rounds: [], reasons: [] }
      entry.rounds.push(n)
      if (!entry.reasons.includes(why)) entry.reasons.push(why)
      issues.set(k, entry)
    }
    if (row.error && !row.grades.some((g) => g.fault && g.layer !== 'diagnostic'))
      put('ERR', '执行异常', '执行异常', row.alert, '请检查目标连接与执行日志。')
    for (const g of row.grades.filter((x) => !x.pass)) {
      const model = g.code.startsWith('M')
      if (g.fault) {
        put(
          g.code,
          (g.layer === 'diagnostic' ? '诊断项 · ' : '') + (g.name || g.label),
          model ? '裁判异常' : g.origin === 'lookup' ? '回查异常' : '执行异常',
          g.reason,
          model ? '查看裁判请求记录，检查输出上限、授权和服务状态。' : '检查接口与回查记录。'
        )
        continue
      }
      put(
        g.code,
        g.name || (g.type === 'field' && g.path ? g.label + ' · ' + g.path : g.label),
        g.layer === 'diagnostic'
          ? '质量诊断'
          : g.pending
            ? '证据不足'
            : g.type === 'field'
              ? '业务核验失败'
              : model
                ? '语义未达标'
                : '规则未通过',
        g.reason,
        g.pending
          ? model
            ? '对照原话与引用，人工校准或复测。'
            : g.type?.startsWith('tool')
              ? '核对完整的工具轨迹和参数。'
              : '配置业务字段或回查，补充证据再复测。'
          : model
            ? '核对原话与判分理由。若评分有误，标注误判并细化标准。'
            : '对照原话、操作和预期逐项复现，修复后重跑该题。'
      )
    }
    const review = reviews[id + '-' + n]
    if (review && review.verdict !== '一致')
      put('HUM', review.verdict, '人工复核', review.note, '补充检查条件并复测，保留原成绩。')
  }
  return [...issues.values()]
}
export function summary(run, state = {}) {
  const reviews = state.reviews || {},
    picked = state.sample || sample(run, run.percent)
  const { id, label, kind, created, k, evalId, change } = run
  const issues = issuesOf(run, reviews)
  return {
    id,
    agent: run.agent,
    suite: run.suite,
    project: run.project,
    judge: run.judge,
    agreement: agreement(run, state.votes),
    label,
    kind,
    created,
    k,
    evalId,
    change,
    score: score(run),
    issues: issues.length,
    sample: picked,
    reviewed: picked.ids.filter((x) =>
      run.rows.filter((r) => r.id === x).every((r) => reviews[x + '-' + r.n])
    ).length,
    ids: run.cases.map((c) => c.id),
    failed: [...new Set(issues.map((x) => x.id))]
  }
}
export function baseline(run, all) {
  return all
    .filter((r) => r.created < run.created && r.kind === run.kind && r.agent?.id === run.agent?.id)
    .map((r) => ({ r, size: r.cases.filter((c) => run.cases.some((x) => x.id === c.id)).length }))
    .filter((x) => x.size)
    .sort((a, b) => b.size - a.size || b.r.created.localeCompare(a.r.created))[0]?.r
}
export function compare(run, old) {
  const items = run.cases.map((c) => {
    const prev = old?.cases.find((x) => x.id === c.id)
    const changedJudge =
      c.checks.some((x) => x.type === 'semantic') && run.judge?.fingerprint !== old?.judge?.fingerprint
    const same = prev && !changedJudge && c.key === prev.key && old.policy?.version === run.policy?.version
    const now = score(run, [c.id]),
      before = prev ? score(old, [c.id]) : null
    let label = !old
      ? '首轮'
      : !prev
        ? '新增'
        : !same
          ? '题目或检查变更'
          : old.k !== run.k
            ? '次数变化'
            : now.errors || now.pending || before.errors || before.pending
              ? '存在未决项'
              : now.count > before.count
                ? '改善'
                : now.count < before.count
                  ? '下降'
                  : '持平'
    const changes = []
    if (prev && !same) {
      if (changedJudge) changes.push('模型裁判配置变更或缺少历史记录')
      if (c.question !== prev.question) changes.push('对话或步骤已调整')
      const names = prev.checks.map((x) => x.label)
      const added = c.checks.filter((x) => !names.includes(x.label))
      const removed = names.filter((label) => !c.checks.some((x) => x.label === label))
      if (added.length) changes.push('新增或修改 ' + added.map((x) => x.label).join('、'))
      if (removed.length) changes.push('旧检查 ' + removed.join('、'))
      if (!changes.length) changes.push('执行方式、检查内容或预期有变化')
    }
    return {
      id: c.id,
      task: c.task,
      now,
      before,
      label,
      diff: changes.join('。'),
      paired: !!same && old.k === run.k && !now.errors && !now.pending && !before.errors && !before.pending
    }
  })
  const group = (task) => {
    const filtered = items.filter((x) => !task || x.task === task)
    const ids = filtered.filter((x) => x.paired).map((x) => x.id)
    const now = score(
        run,
        filtered.map((x) => x.id)
      ),
      before = old
        ? score(
            old,
            filtered.filter((x) => x.before).map((x) => x.id)
          )
        : null
    const delta = ids.length ? (score(run, ids).rate - score(old, ids).rate) * 100 : null
    const details = filtered
      .filter((x) => x.diff)
      .map((x) => x.id + ' ' + x.diff)
      .join('。')
    return {
      task,
      now,
      before,
      delta,
      details,
      matched: ids.length,
      changed: filtered.filter((x) => x.label === '题目或检查变更').length,
      items: filtered.map((x) => x.id)
    }
  }
  let files = null
  if (run.snapshot && old?.snapshot) {
    const keys = Object.keys({ ...run.snapshot.files, ...old.snapshot.files })
    files = keys.filter((k) => run.snapshot.files[k] !== old.snapshot.files[k])
  }
  return {
    items,
    overall: group(),
    tasks: [...new Set(items.map((x) => x.task))].map(group),
    files,
    limited: false,
    removed: old?.cases.filter((x) => !run.cases.some((c) => c.id === x.id)).map((x) => x.id) || []
  }
}
export function report(run, old, state = {}) {
  const { cases, rows, snapshot } = run
  const adjusted = run.policy && corrected(run, state)
  const cal = run.policy && calibration(run, state)
  return {
    ...summary(run, state),
    ...(adjusted
      ? {
          calibrated: score(adjusted),
          calibratedRows: adjusted.rows.map(({ id, n, pass, pending, error }) => ({
            id,
            n,
            pass,
            pending,
            error
          })),
          calibration: cal,
          gate: release(adjusted, cal)
        }
      : {}),
    cases,
    rows,
    version: snapshot?.version,
    notes: run.notes || {},
    reviews: state.reviews || {},
    votes: state.votes || {},
    issues: issuesOf(run, state.reviews),
    comparison: compare(run, old),
    baseline: old ? summary(old) : null
  }
}

export const voteKey = (id, n, code) => [id, n, code].join('/')
export const canVote = (row, g) =>
  (!row.error || row.partialGrade) && !g.fault && !g.pending && /^M\d+$/.test(g.code) && !!row.output
export function agreement(run, votes = {}) {
  let eligible = 0,
    up = 0,
    falsePass = 0,
    falseFail = 0
  for (const row of run.rows)
    for (const g of row.grades) {
      if (!canVote(row, g)) continue
      eligible++
      const vote = votes[voteKey(row.id, row.n, g.code)]?.vote
      if (vote === 'up') up++
      if (vote === 'down') g.pass ? falsePass++ : falseFail++
    }
  const rated = up + falsePass + falseFail
  return { eligible, rated, up, falsePass, falseFail, rate: rated ? up / rated : null }
}

export function rateJudge(run, state, body) {
  const row = run.rows.find((x) => x.id === body.caseId && x.n === Number(body.n))
  const g = row?.grades.find((x) => x.code === body.code)
  requireThat(g && canVote(row, g), '仅可评价已完成且有效的模型判分')
  requireThat(['up', 'down', 'clear'].includes(body.vote), '请选择赞同、反对或撤销')
  const key = voteKey(row.id, row.n, g.code)
  const votes = (state.votes ??= {})
  const event = {
    vote: body.vote,
    reviewer: clean(body.reviewer, 40),
    note: clean(body.note, 600),
    at: new Date().toISOString(),
    original: g.pass,
    recordId: row.recordId
  }
  ;(state.voteHistory ??= []).push({ key, ...event })
  if (body.vote === 'clear') delete votes[key]
  else votes[key] = event
  return { key, entry: votes[key] || null, agreement: agreement(run, votes) }
}
