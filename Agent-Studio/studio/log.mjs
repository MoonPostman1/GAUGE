import { DatabaseSync } from 'node:sqlite'
import { existsSync } from 'node:fs'
import { normalize, agreement, voteKey } from './stats.mjs'

// Result JSON does not contain per-record timestamps. Match the local DB by
// both batch and record ID. Missing evidence stays empty for older imports.
export function attachTimes(db, run) {
  if (!run.evalId || !existsSync(db)) return
  const conn = new DatabaseSync(db, { readOnly: true })
  try {
    const rows = conn.prepare('SELECT id,created_at FROM eval_results WHERE eval_id=?').all(run.evalId)
    const times = new Map(rows.map((x) => [x.id, dbTime(x.created_at)]))
    for (const row of run.rows) row.recorded ??= times.get(row.recordId)
  } finally {
    conn.close()
  }
}
function dbTime(v) {
  return typeof v === 'string' && /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(v)
    ? v.replace(' ', 'T') + 'Z'
    : undefined
}

// Only committed Promptfoo rows count. Do not infer successes from stdout or a progress counter.
export function fromDatabase(db, job, evalId) {
  const results = []
  if (evalId && existsSync(db)) {
    const conn = new DatabaseSync(db, { readOnly: true })
    try {
      const records = conn
        .prepare(
          'SELECT id, test_idx, created_at, test_case, response, grading_result, latency_ms, success, error, failure_reason FROM eval_results WHERE eval_id=? ORDER BY rowid'
        )
        .iterate(evalId)
      for (const rec of records) {
        const vars = JSON.parse(rec.test_case).vars
        if (job.cases[Math.floor(rec.test_idx / job.k)]?.id !== vars.case_id)
          throw Error('题号与运行清单不一致')
        results.push({
          id: rec.id,
          vars,
          testIdx: rec.test_idx,
          latencyMs: rec.latency_ms,
          error: rec.error,
          recorded: dbTime(rec.created_at),
          success: rec.success === 1,
          failureReason: rec.failure_reason,
          response: JSON.parse(rec.response || 'null'),
          gradingResult: JSON.parse(rec.grading_result || 'null')
        })
      }
    } finally {
      conn.close()
    }
  }
  return normalize({ evalId, results: { results } }, job, true)
}
export function activity(run, state, status, message = '', hasReport = false) {
  const names = new Map(run.cases.map((c) => [c.id, c.title]))
  const rows = run.rows
    .map((row) => {
      const bad = row.grades
        .filter((g) => !g.pass && g.layer !== 'diagnostic')
        .sort((a, b) => Number(b.layer === 'red') - Number(a.layer === 'red'))
      const first = bad.find((g) => g.fault) || bad.find((g) => !g.pending) || bad[0]
      const hint = (
        row.alert ||
        (first
          ? first.code +
            ' ' +
            (first.reason || first.label) +
            (bad.length > 1 ? ' · 另有 ' + (bad.length - 1) + ' 项需查看' : '')
          : '') ||
        row.note ||
        ''
      )
        .replace(/^Custom function threw error:\s*/i, '判分异常 · ')
        .replace(/^用例执行异常 · /, '')
      const votes = row.grades.map((g) => state?.votes?.[voteKey(row.id, row.n, g.code)]?.vote)
      const vote = votes.includes('down') ? 'down' : votes.find(Boolean)
      return {
        id: row.id,
        n: row.n,
        title: names.get(row.id),
        index: row.index,
        ms: row.ms,
        recorded: row.recorded,
        error: row.error,
        errorKind: row.errorKind,
        pending: row.pending,
        pass: row.pass,
        watch: !!row.note || vote === 'down',
        vote,
        hint: hint.length > 119 ? hint.slice(0, 118) + '…' : hint,
        ok: row.grades.filter((g) => g.pass).length,
        checks: row.grades.length,
        // Keep full evidence in the per-execution response, out of the polling payload.
        signals: row.grades.map((g) => ({
          code: g.code,
          title: String(g.name || (g.type === 'field' && g.path) || g.label || g.code).slice(0, 64),
          state:
            (row.error && !row.partialGrade) || g.fault
              ? 'fault'
              : g.pending
                ? 'pending'
                : g.pass
                  ? 'pass'
                  : 'fail',
          diagnostic: g.layer === 'diagnostic'
        })),
        calls: row.turns.flatMap((t) => t.trace?.calls || []).length,
        diagnostics: row.grades.filter((g) => g.layer === 'diagnostic' && !g.pass).length,
        rechecks: row.grades.filter((g) => g.reviews?.length > 1).length,
        fields: row.grades.filter((x) => x.type === 'field').length,
        matched: row.grades.filter((x) => x.type === 'field' && x.pass).length,
        semantic: row.grades.some((g) => g.code.startsWith('M') && !g.fault)
      }
    })
    .sort((a, b) => a.index - b.index)
  return {
    id: run.id,
    agent: run.agent,
    label: run.label,
    kind: run.kind,
    evalId: run.evalId,
    created: run.created,
    total: run.cases.length * run.k,
    k: run.k,
    rows,
    status,
    message,
    hasReport,
    agreement: agreement(run, state?.votes)
  }
}
