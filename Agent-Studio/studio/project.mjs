import { policy, freeze, suiteInfo, suiteDiff, calibrate, reference } from './policy.mjs'
import { forRun } from './criteria.mjs'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync, writeFileSync, renameSync, existsSync, readdirSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { requireThat, levels, typeNames, validate, clean, uid, toTestId, hash } from './catalog.mjs'
import { variantOf, unpack } from './design.mjs'
import { normalize, report, summary, baseline, sample, issuesOf, rateJudge } from './stats.mjs'
import { checkCompatibility, registry } from './agents.mjs'
import { modelConfig } from './model.mjs'
import { documents } from './documents.mjs'
import { activity, fromDatabase, attachTimes } from './log.mjs'
import { markdown } from './export.mjs'
import { launch, snapshot } from './execute.mjs'
export function openProject(home, profile, rename, onActivity = () => {}) {
  const store = join(home, 'pf')
  const db = join(store, 'promptfoo.db')
  const dirs = join(home, 'runs'),
    stateFile = join(home, 'state.json')
  mkdirSync(dirs, { recursive: true, mode: 0o700 })
  const connections = registry(home)
  const pending = new Map()
  const finished = new Map()
  const load = (p) => JSON.parse(readFileSync(p, 'utf8'))
  const atomic = (file, data) => {
    writeFileSync(file + '.next', typeof data === 'string' ? data : JSON.stringify(data), { mode: 0o600 })
    renameSync(file + '.next', file)
  }
  const state = existsSync(stateFile)
    ? load(stateFile)
    : { cases: {}, versions: {}, annotations: {}, last: null }
  const save = () => atomic(stateFile, state)
  state.suites ??= []
  const suite = (id) => {
    const found = state.suites.find((v) => v.id === id)
    requireThat(found && hash(found.cases) === found.digest, '找不到此评测集，或版本内容已损坏')
    return found
  }
  state.profile = { ...profile }
  const docs = documents({
    state,
    pick: (id) => pick(id),
    batchSave,
    save,
    modelFor: (body) => modelConfig(connections.resolve(body.modelId, body.modelRevision))
  })
  const all = []
  let active = null,
    control = null
  const warnings = []
  const lookup = (id) => {
    const r = all.find((x) => x.id === id)
    requireThat(r, '找不到该批次')
    return r
  }
  const caseList = () => state.cases
  const pick = (id) => {
    const list = caseList()
    requireThat(Object.hasOwn(list, id), '找不到这道题')
    return list[id]
  }
  const anno = (id) => (state.annotations[id] ??= {})
  const result = (r, b) =>
    report(r, b === 'none' ? null : b ? lookup(b) : baseline(r, all), state.annotations[r.id])
  const persistReport = (r) => {
    const dir = join(dirs, r.id)
    mkdirSync(dir, { recursive: true, mode: 0o700 })
    atomic(join(dir, 'report.md'), markdown(result(r)))
  }
  const clock = () => new Date().toISOString()
  function record(dir, raw, fresh = false) {
    const manifest = load(join(dir, 'manifest.json'))
    if (all.some((x) => x.id === manifest.id)) return
    const run = normalize(raw, manifest)
    try {
      if (fresh || existsSync(join(dir, 'activity.json'))) attachTimes(db, run)
    } catch {
      warnings.push(run.label + ' 缺少可读的逐条时间，保留原始作答')
    }
    all.push(run)
    all.sort((a, b) => a.created.localeCompare(b.created))
    pending.delete(run.id)
    if (fresh) persistReport(run)
  }
  function restore() {
    for (const name of readdirSync(dirs).sort()) {
      const dir = join(dirs, name)
      if (!/^run-[0-9a-f]+$/.test(name) || !existsSync(join(dir, 'manifest.json'))) continue
      if (existsSync(join(dir, 'activity.json'))) pending.set(name, load(join(dir, 'activity.json')))
      if (existsSync(join(dir, 'results.json'))) {
        try {
          record(dir, load(join(dir, 'results.json')))
          if (pending.has(name)) finished.set(name, pending.get(name))
          pending.delete(name)
        } catch {
          warnings.push(name + ' 的结果不完整，已跳过')
        }
      }
    }
  }
  restore()
  function alive(pid) {
    if (!pid) return false
    try {
      return execFileSync('ps', ['-p', String(pid), '-o', 'command='], { encoding: 'utf8' }).includes(
        join(dirs, state.last.id, 'suite.json')
      )
    } catch {
      return false
    }
  }
  function recover() {
    if (state.last?.status !== '运行中' || control) return
    if (alive(state.last.pid)) {
      active = state.last
      return
    }
    restore()
    const run = all.find((x) => x.id === state.last.id)
    state.last = {
      ...state.last,
      status: run ? '已完成' : '已中断',
      message: run ? '已恢复已完成的结果。重启期间未自动发起后续批次。' : '没有收到完整结果，未自动重复扣费。'
    }
    active = null
    save()
  }
  recover()
  function logSource(id) {
    const complete = all.find((x) => x.id === id)
    if (complete) return complete
    const row = active?.id === id ? active : pending.get(id)
    requireThat(row && /^run-[0-9a-f]+$/.test(id), '该批次暂无执行记录')
    return fromDatabase(db, load(join(dirs, id, 'manifest.json')), row.evalId)
  }
  function logs(id, caseId, n) {
    const run = logSource(id)
    const a = state.annotations[id]
    if (caseId) {
      const rows = run.rows.filter((x) => x.id === caseId && x.n === Number(n))
      requireThat(rows.length === 1, '该次判分尚未写入，请稍后刷新')
      return {
        id,
        kind: run.kind,
        label: run.label,
        agent: run.agent,
        judge: run.judge,
        cases: run.cases.filter((c) => c.id === caseId),
        rows,
        votes: a?.votes || {},
        reviews: a?.reviews || {},
        liveOnly: true
      }
    }
    const meta = state.last?.id === id ? state.last : pending.get(id) || finished.get(id)
    const complete = all.includes(run)
    const status =
      meta?.status === '运行中' && active?.id !== id
        ? complete
          ? '已完成'
          : '已中断'
        : meta?.status || '已完成'
    return activity(run, a, status, meta?.message, complete)
  }
  function progress() {
    recover()
    let done = 0
    if (active?.evalId && existsSync(db) && /^eval-[\w:T-]+$/.test(active.evalId)) {
      let conn
      try {
        conn = new DatabaseSync(db, { readOnly: true })
        done = Number(
          conn.prepare('SELECT COUNT(*) AS n FROM eval_results WHERE eval_id=?').get(active.evalId).n
        )
      } catch {
        done = active.done || 0
      } finally {
        conn?.close()
      }
      active.done = done
    }
    return active ? { ...active, done } : state.last
  }
  function batchSave(body, defer = false) {
    const items = body.items
    requireThat(
      Array.isArray(items) && items.length && items.length <= 120,
      '请选择要保存的用例，每批最多 120 条'
    )
    const result = [],
      pending = {},
      prior = {}
    for (const item of items) {
      const prev = item.id ? pick(item.id) : undefined
      if (prev) requireThat(prev.version === item.version, '用例版本已更新，请刷新后再编辑')
      const c = validate(item, prev)
      if (c.parent) pick(c.parent)
      const match = Object.values({ ...caseList(), ...pending }).find(
        (x) => x.id !== c.id && toTestId(x) === toTestId(c) && x.status !== '已归档'
      )
      if (match && !prev) {
        result.push({ id: match.id, existing: true })
        continue
      }
      if (prev) prior[c.id] = prev
      result.push({ id: c.id })
      pending[c.id] = c
    }
    for (const [id, p] of Object.entries(prior)) (state.versions[id] ??= []).push(p)
    Object.assign(state.cases, pending)
    if (!defer) save()
    return result
  }
  function plan(body) {
    requireThat(!active, '已有批次正在运行')
    const k = Number(body.k),
      percent = Number(body.percent),
      pilot = Number(body.pilot),
      mode = body.mode
    requireThat(['auto', 'pilot', 'full'].includes(mode), '请选择运行方式')
    requireThat(Number.isInteger(k) && k >= 1 && k <= 20, '每题运行 1 到 20 次')
    requireThat(Number.isFinite(percent) && percent >= 0 && percent <= 100, '抽查范围为 0 到 100%')
    requireThat(Array.isArray(body.ids) && body.ids.length && body.ids.length <= 500, '请选择 1 至 500 题')
    const frozen = body.suiteId ? suite(body.suiteId) : null
    if (frozen)
      requireThat(hash(body.ids) === hash(frozen.cases.map((c) => c.id)), '冻结版本的范围、顺序不能变更')
    const source = frozen ? frozen.cases : [...new Set(body.ids)].map(pick)
    if (!frozen && body.versions)
      requireThat(
        source.every((c, i) => c.version === body.versions[i]),
        '用例已变化，请刷新'
      )
    const cases = source.map(forRun)
    requireThat(
      cases.every((c) => c.checks.length),
      '每题至少启用一条判分项'
    )
    const link = connections.resolve(body.agentId, body.agentRevision)
    checkCompatibility(link.a, cases)
    const { id, name, type, model, revision } = link.a
    const agent = { id, name, type, model, revision }
    requireThat(
      cases.every((c) => c.status !== '已归档'),
      '请先恢复已归档的题'
    )
    requireThat(mode === 'full' || [1, 2].includes(pilot), '试跑 1 到 2 题')
    const notes = Object.fromEntries(
      [...new Set(cases.map((c) => c.task))].map((t) => [t, clean(body.notes?.[t], 400)])
    )
    const common = {
      policy: policy(state.policy),
      ...(frozen ? { suite: suiteInfo(frozen) } : {}),
      project: { id: profile.id, name: state.profile.name, environment: state.profile.environment },
      agent,
      label: clean(body.label, 68) || name + ' ' + new Date().toLocaleString('zh-CN'),
      change: clean(body.change, 1200),
      notes,
      percent,
      snapshot: snapshot()
    }
    const batch = (kind, cases, k) => ({ ...common, id: uid('run'), cases, kind, k })
    const pilots = cases.slice(0, pilot)
    return {
      cases,
      link,
      jobs: [
        ...(mode === 'full' ? [] : [batch('试跑', pilots, 1)]),
        ...(mode === 'pilot' ? [] : [batch('全量', cases, k)])
      ]
    }
  }
  async function runJobs({ jobs, link }) {
    const controller = new AbortController()
    control = controller
    onActivity(1)
    try {
      for (const job of jobs) {
        job.created = clock()
        job.reference = reference(job, all, state.annotations)
        const { id, label, created, kind, k } = job
        active = state.last = {
          agent: job.agent,
          id,
          label,
          created,
          kind,
          status: '运行中',
          total: job.cases.length * k,
          follow: kind === '试跑' && jobs.length > 1
        }
        save()
        const dir = join(dirs, id)
        const noteStatus = () => {
          pending.set(id, { ...active })
          atomic(join(dir, 'activity.json'), active)
        }
        const raw = await launch(
          job,
          dir,
          (evalId, pid) => {
            Object.assign(active, { evalId, pid })
            noteStatus()
            save()
          },
          controller.signal,
          store,
          link
        )
        record(dir, raw, true)
        const run = lookup(id),
          s = summary(run)
        if (controller.signal.aborted) throw Error('已停止，完整产出的结果已保留。')
        const blocked = active.follow && s.score.count !== s.score.total
        state.last = {
          ...active,
          done: s.score.total,
          status: blocked ? (s.score.failed ? '试跑未过' : '试跑待复核') : '已完成',
          message: blocked
            ? '已暂停后续全量。业务未过 ' +
              s.score.failed +
              ' 次，异常 ' +
              s.score.errors +
              ' 次，证据待核 ' +
              s.score.pending +
              ' 次。'
            : '本批通过 ' +
              s.score.count +
              '/' +
              s.score.total +
              ' 次，业务未过 ' +
              s.score.failed +
              ' 次，异常 ' +
              s.score.errors +
              ' 次，证据待核 ' +
              s.score.pending +
              ' 次。'
        }
        save()
        finished.set(id, state.last)
        atomic(join(dir, 'activity.json'), state.last)
        if (blocked) break
        if (active.follow && snapshot().version !== job.snapshot.version) {
          state.last.message = '试跑期间代码有变化，已暂停全量，请确认版本。'
          save()
          break
        }
      }
    } catch (e) {
      state.last = {
        ...active,
        status: controller.signal.aborted ? '已停止' : '运行异常',
        message: clean(e.message, 240)
      }
      if (active && existsSync(join(dirs, active.id, 'manifest.json'))) {
        if (!all.some((x) => x.id === active.id)) pending.set(active.id, state.last)
        else finished.set(active.id, state.last)
        atomic(join(dirs, active.id, 'activity.json'), state.last)
      }
    } finally {
      active = null
      control = null
      onActivity(-1)
      save()
    }
  }
  function overview() {
    const current = progress()
    const runs = all.map((r) => summary(r, state.annotations[r.id])).reverse()
    const issues = all
      .flatMap((r) => issuesOf(r, state.annotations[r.id]?.reviews).map((x) => ({ ...x, run: r.id })))
      .reverse()
    return {
      agents: connections.all(),
      keychainAvailable: connections.keychainAvailable,
      policy: policy(state.policy),
      suites: state.suites.map(suiteInfo),
      project: state.profile,
      documents: docs.list(),
      judge: '未配置',
      unfinished: [...pending.values()].map((x) => ({
        ...x,
        status: x.id === active?.id ? '运行中' : x.status === '运行中' ? '已中断' : x.status
      })),
      cases: Object.values(caseList()),
      levels,
      typeNames,
      runs,
      issues,
      warnings,
      current,
      settings: { k: 3, percent: 10, pilot: 2, ...state.settings, name: state.profile.name }
    }
  }
  function suggest(body) {
    const run = body.run ? lookup(body.run) : null
    const ids = [...new Set(body.ids || [])]
    requireThat(ids.length && ids.length <= 100, '请每次选择 1 到 100 题扩展')
    const issues = run ? issuesOf(run, state.annotations[run.id]?.reviews) : []
    const items = []
    for (const id of ids) {
      let c = pick(id)
      const original = run?.cases.find((x) => x.id === id)
      if (original) c = original
      const why = issues
        .filter((x) => x.id === id)
        .map((x) => x.title + ' ' + x.reasons[0])
        .join(' / ')
        .slice(0, 500)
      for (let j = 0; j < (ids.length === 1 ? 3 : 1); j++) {
        const draft = variantOf(c, why, j)
        draft.source = (run ? run.label + ' / ' : '') + draft.source
        draft.revision = run?.id || 'v' + c.version
        items.push(draft)
      }
    }
    return {
      items,
      found: items.length,
      name: '补充用例',
      focus: '按原题生成不同问法。检查对应步骤和数据后再启用。'
    }
  }
  async function api(op, body) {
    switch (op) {
      case 'policy':
        state.policy = policy(body)
        save()
        return state.policy
      case 'freeze': {
        const v = freeze(body, state.suites, pick)
        state.suites.unshift(v)
        save()
        return suiteInfo(v)
      }
      case 'suite': {
        const v = suite(body.id)
        const prev = body.before
          ? suite(body.before)
          : state.suites.find((s) => s.name === v.name && s.version === v.version - 1)
        return {
          ...v,
          before: prev ? suiteInfo(prev) : null,
          changes: prev ? suiteDiff(prev.cases, v.cases) : [],
          current: suiteDiff(
            v.cases,
            v.cases.map((c) => pick(c.id))
          )
        }
      }
      case 'calibrate': {
        const run = lookup(body.id)
        const event = calibrate(run, anno(run.id), body)
        save()
        persistReport(run)
        return event
      }
      case 'agentProbe':
        return connections.probe(body)
      case 'agentSave':
        return connections.save(body)
      case 'agentRetry':
        return connections.retry(body.id)
      case 'agentRemove':
        return connections.remove(body.id)
      case 'vote': {
        const run = logSource(body.id)
        const data = rateJudge(run, anno(run.id), body)
        save()
        if (all.includes(run)) persistReport(run)
        return data
      }
      case 'unpack':
        return { text: unpack(body.bytes) }
      case 'design':
        return docs.generate(body)
      case 'saveDesign':
        return docs.commit(body)
      case 'document':
        return docs.load(body.revision)
      case 'profile': {
        state.profile = rename(body)
        save()
        return state.profile
      }
      case 'validateDraft':
        validate(body.item)
        return { ok: true }
      case 'save':
        return batchSave(body)
      case 'suggest':
        return suggest(body)
      case 'versions':
        return state.versions[pick(body.id).id] || []
      case 'settings': {
        const name = clean(body.name, 48),
          k = Number(body.k),
          percent = Number(body.percent),
          pilot = Number(body.pilot)
        requireThat(
          name &&
            Number.isInteger(k) &&
            k >= 1 &&
            k <= 20 &&
            [1, 2].includes(pilot) &&
            percent >= 0 &&
            percent <= 100,
          '请填写名称、合法次数和比例'
        )
        state.profile = rename({ ...state.profile, name })
        state.settings = { k, percent, pilot }
        save()
        return { ok: true }
      }
      case 'run': {
        const p = plan(body)
        if (p.jobs.some((j) => j.cases.some((c) => c.checks.some((r) => r.type === 'semantic')))) {
          requireThat(
            body.judgeId && body.judgeId !== p.link.a.id,
            '请选择另一条 OpenAI 兼容连接作为独立裁判'
          )
          const judge = modelConfig(connections.resolve(body.judgeId, body.judgeRevision))
          p.link.judge = judge
          const { model, url } = judge
          for (const job of p.jobs) job.judge = { model, fingerprint: hash([url, model]) }
        }
        requireThat(!active, '已有批次在运行')
        void runJobs(p)
        return progress()
      }
      case 'cancel':
        requireThat(control && active?.id === body.id, '该批次已结束或由上一进程启动')
        control.abort()
        return { ok: true }
      case 'sample': {
        const run = lookup(body.id),
          a = anno(run.id)
        a.sample = sample(run, Number(body.percent), body.shuffle ? uid('draw') : a.sample?.seed || run.id)
        save()
        persistReport(run)
        return a.sample
      }
      case 'review': {
        const run = lookup(body.id),
          a = anno(run.id)
        const row = run.rows.find((r) => r.id === body.caseId && r.n === Number(body.n))
        requireThat(row, '找不到该次作答')
        const note = clean(body.note, 1200),
          verdict = body.verdict
        requireThat(['一致', '漏判', '误判', '待核实'].includes(verdict), '请选择复核结论')
        requireThat(verdict === '一致' || note, '请记录复核依据')
        const review = { verdict, note, reviewer: clean(body.reviewer, 40), at: clock() }
        a.reviews ??= {}
        const key = row.id + '-' + row.n
        if (a.reviews[key]) (a.changelog ??= []).push({ key, ...a.reviews[key] })
        a.reviews[key] = review
        save()
        persistReport(run)
        return review
      }
      default:
        throw Error('未支持的操作')
    }
  }
  return { overview, progress, logs, report: (id, b) => result(lookup(id), b), api }
}
