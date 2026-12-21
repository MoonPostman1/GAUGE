import { agentTitle, protocols } from './protocols.mjs'
import { fieldTitle } from './evidence.mjs'
import { layerOf, rowVerdict } from './criteria.mjs'
import { voteKey } from './stats.mjs'
const f = (x) =>
  String(x ?? '')
    .replace(/[<>|\\*_\x60#\[\]]/g, '\\$&')
    .replace(/\n/g, ' / ')
const pct = (v) => (v === null ? '—' : (v * 100).toFixed(1) + '%')
const delta = (v) => (v === null ? '不可比' : (v > 0 ? '+' : '') + v.toFixed(1) + ' 个百分点')
const rate = (s) => (s?.total ? s.count + '/' + s.total + ' · ' + pct(s.rate) : '—')
function releaseLines(r) {
  if (!r.gate) return ['历史批次未配置门禁。', '']
  const { status, checks, reference, metrics, policy } = r.gate
  const cal = r.calibration
  return [
    '## 上线建议 · ' + status,
    '',
    '评测集　' + (r.suite ? f(r.suite.name) + ' v' + r.suite.version + ' · ' + r.suite.digest : '未冻结'),
    '',
    '原始通过 ' +
      rate(r.score) +
      '，校准后 ' +
      rate(r.calibrated) +
      '，正式范围 ' +
      rate(metrics) +
      '。仅提供建议。',
    '',
    '门禁基线　' +
      (reference ? f(reference.label) + ' · ' + reference.id : '未选取') +
      '。' +
      (policy.includeChallenge ? '包含挑战题。' : '普通挑战题不纳入正式通过率，红线始终适用。'),
    '',
    '|门禁项|状态|依据|',
    '|---|---|---|',
    ...checks.map(
      (x) =>
        '|' +
        f(x.name) +
        '|' +
        { ok: '符合', skip: '跳过', wait: '待复核', block: '拦下' }[x.status] +
        '|' +
        f(x.detail) +
        '|'
    ),
    '',
    '正式范围 P95 用时 ' +
      (metrics.p95 == null ? '未采集' : metrics.p95 + ' ms') +
      '，被测端 Token ' +
      (metrics.tokens ?? '未完整采集') +
      '，被测端费用 ' +
      (metrics.cost == null
        ? '未完整采集'
        : Number(metrics.cost.toPrecision(8)) + ' ' + f(metrics.currency)) +
      '。',
    '',
    '## 人工校准',
    '',
    '固定随机样本已核 ' +
      cal.rated +
      '/' +
      cal.target +
      ' 项，一致率 ' +
      pct(cal.rate) +
      '，误放 ' +
      cal.falsePass +
      '，误拒 ' +
      cal.falseFail +
      '。点赞与点踩只作反馈。',
    ...cal.history.map(
      (x) =>
        '- ' +
        f(x.key) +
        ' · ' +
        { pass: '人工通过', fail: '人工未过', clear: '撤销校准' }[x.action] +
        ' · ' +
        f(x.reviewer) +
        ' · ' +
        f(x.note) +
        ' · ' +
        f(x.at)
    ),
    '',
    '以下原始指标和问题记录不随校准变更。',
    ''
  ]
}
export function markdown(r) {
  const s = r.score,
    b = r.baseline,
    c = r.comparison
  const lines = [
    '# ' + f(r.project?.name || 'Agent 评测') + ' · ' + f(r.label),
    '',
    '环境　' + f(r.project?.environment || '未指定'),
    '',
    '被测 Agent　' +
      f(agentTitle(r.agent)) +
      ' · ' +
      f(protocols[r.agent?.type] || '未记录') +
      (r.agent?.model ? ' · ' + f(r.agent.model) : '') +
      '　' +
      f(r.agent?.id || ''),
    ...(r.judge ? ['', '模型裁判　' + f(r.judge.model)] : []),
    '',
    r.kind +
      '　' +
      new Date(r.created).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' }) +
      ' 北京时间　' +
      r.evalId,
    '',
    ...releaseLines(r),
    '## 原始结论',
    '',
    s.size +
      ' 道题，每题 ' +
      r.k +
      ' 次。共通过 ' +
      rate(s) +
      '，业务未过 ' +
      s.failed +
      ' 次，裁判异常 ' +
      s.judgeErrors +
      ' 次，证据待核 ' +
      s.pending +
      ' 次，回查异常 ' +
      s.lookupErrors +
      ' 次，执行异常 ' +
      s.executionErrors +
      ' 次。' +
      'LLM 项次中有 ' +
      s.judgeFaults +
      ' 项异常、' +
      s.judgePending +
      ' 项待核，自动重试 ' +
      s.retries +
      ' 次。必过题' +
      (!s.required
        ? '未设置'
        : !s.blocked.length && !s.unresolved.length
          ? '全部稳定通过'
          : [
              s.blocked.length ? '业务未过 ' + s.blocked.join('、') : '',
              s.unresolved.length ? '待复核 ' + s.unresolved.join('、') : ''
            ]
              .filter(Boolean)
              .join('，')) +
      '。提炼出 ' +
      r.issues.length +
      ' 项问题或观察记录。',
    '',
    '|指标|参照批次|本次|',
    '|---|---:|---:|',
    ...[
      ['每次执行通过率', rate],
      ['首轮通过', (x) => x.first + '/' + x.size],
      ['至少一次通过 · pass@k', (x) => x.any + '/' + x.size],
      ['每次都通过 · pass^k', (x) => x.all + '/' + x.size],
      ['回复文字', (x) => x.textChecks.join('/')],
      ['响应字段', (x) => x.responseChecks.join('/')],
      ['只读回查', (x) => x.lookupChecks.join('/')],
      ['工具检查', (x) => x.tools.join('/')],
      ['红线', (x) => x.red.join('/')],
      ['质量诊断', (x) => x.diagnostic.join('/')],
      ['规则检查', (x) => x.rule.join('/')],
      ['语义检查', (x) => x.semantic.join('/')]
    ].map(([label, fn]) => '|' + label + '|' + (b ? fn(b.score) : '—') + '|' + fn(s) + '|'),
    '',
    '参照批次为 ' +
      (b ? f(agentTitle(b.agent) + ' · ' + b.label) + '（' + b.evalId + '，每题 ' + b.k + ' 次）' : '无') +
      '。同题同检查且次数相同的 ' +
      c.overall.matched +
      ' 题，通过率变化为 ' +
      delta(c.overall.delta) +
      '。' +
      (c.limited ? '历史数据只能比对题面与检查名称，无法确认判分实现完全一致。' : ''),
    '',
    '## 本次改动',
    '',
    f(r.change) || '未填写改动说明。',
    '',
    '版本指纹 ' +
      (r.version || '历史未记录') +
      '。' +
      (c.files
        ? '文件内容变化（不代表成绩变化原因） ' + (c.files.map(f).join('、') || '无')
        : '无可比文件快照。'),
    '',
    '## 任务对照',
    '',
    '|任务|参照（关联题）|本次|可比题数|可比变化|变更说明|',
    '|---|---:|---:|---:|---:|---|',
    ...c.tasks.map((t) =>
      [
        '',
        f(t.task),
        rate(t.before),
        rate(t.now),
        t.matched,
        delta(t.delta),
        f(r.notes[t.task] || t.details),
        ''
      ].join('|')
    ),
    '',
    '## 用例对照',
    '',
    '|编号|题目|参照|本次|变化|',
    '|---|---|---:|---:|---|',
    ...c.items.map((x, i) =>
      [
        '',
        x.id,
        f(r.cases[i].title),
        rate(x.before),
        rate(x.now),
        f(x.label + (x.diff ? ' · ' + x.diff : '')),
        ''
      ].join('|')
    ),
    '',
    '参照中有、本批未测的题为 ' + (c.removed.join('、') || '无') + '。',
    '',
    '## 问题与建议',
    '',
    ...r.issues.map(
      (x) =>
        '- ' +
        x.id +
        ' 第 ' +
        x.rounds.join('、') +
        ' 次 · ' +
        f(x.category) +
        ' · ' +
        x.code +
        ' ' +
        f(x.title) +
        '。' +
        f(x.reasons.join(' / ')) +
        ' ' +
        f(x.fix)
    ),
    ...(!r.issues.length ? ['本轮检查范围内未发现问题。'] : []),
    '',
    '## 抽查',
    '',
    '按题随机抽取 ' +
      r.sample.percent +
      '%，向上取整，抽中 ' +
      (r.sample.ids.join('、') || '0 题') +
      '。完整复核 ' +
      r.reviewed +
      ' 题。人工结论单列，保留原分。',
    ...Object.entries(r.reviews).map(
      ([key, x]) => '- ' + key + ' ' + f(x.verdict) + ' ' + f(x.note) + ' ' + f(x.reviewer)
    ),
    '',
    '## 模型裁判二次评价',
    '',
    '有效模型判分 ' +
      r.agreement.eligible +
      ' 条，已评 ' +
      r.agreement.rated +
      ' 条。赞同 ' +
      r.agreement.up +
      '，认为误放 ' +
      r.agreement.falsePass +
      '，认为误拒 ' +
      r.agreement.falseFail +
      '。主动评价赞同率 ' +
      pct(r.agreement.rate) +
      '。仅统计主动评价的条目，原分不变。',
    ...Object.entries(r.votes).map(
      ([k, x]) =>
        '- ' +
        f(k) +
        ' · ' +
        (x.vote === 'up' ? '赞同' : '不赞同') +
        ' · ' +
        f(x.reviewer) +
        ' ' +
        f(x.note) +
        ' ' +
        f(x.at)
    ),
    '',
    '## 范围与证据',
    '',
    '本批业务核验 ' +
      s.evidence +
      ' 项次，待核实 ' +
      s.pending +
      ' 次。仅按已配置字段取证，文字答复不能证明业务已完成。' +
      '每次必须满足红线和成功必需项。质量诊断仅供参考。执行异常计入总次数且不计通过，单独列出。费用统计仅按被测端返回的完整数据计算，不含裁判费用。'
  ]
  for (const item of r.cases) {
    lines.push(
      '',
      '### ' + item.id + ' · ' + f(item.title),
      '',
      f(item.source) + '　' + f(item.levels.join('、')),
      '',
      f(item.question),
      '',
      f(item.expected || item.memo)
    )
    for (const row of r.rows.filter((x) => x.id === item.id)) {
      const adjusted = r.calibratedRows?.find((x) => x.id === item.id && x.n === row.n)
      lines.push(
        '',
        '**第 ' + row.n + ' 次　' + rowVerdict(row) + '**　' + f(row.alert),
        '记录 ' +
          f(row.recordId || '未记录') +
          (row.recorded ? ' · 记录于 ' + row.recorded : '') +
          ' · 用时 ' +
          (row.ms == null ? '未记录' : row.ms + ' ms'),
        '',
        ...(adjusted ? ['校准后　' + rowVerdict(adjusted), ''] : []),
        ...row.turns.flatMap((t, i) =>
          (t.business || []).flatMap((field) => [
            '第 ' + (i + 1) + ' 轮业务明细 · ' + f(field.path) + ' ' + f(field.warning),
            ...field.rows.map((x) => '- ' + f(x.id) + ' ' + f(x.text))
          ])
        ),
        ...row.turns.flatMap((t, i) =>
          !t.trace
            ? []
            : [
                '第 ' +
                  (i + 1) +
                  ' 轮工具轨迹　' +
                  (t.trace.complete ? t.trace.calls.length + ' 次' : f(t.trace.warning)),
                ...t.trace.calls.map(
                  (x) =>
                    '- ' +
                    x.id +
                    ' · ' +
                    f(x.name) +
                    ' · ' +
                    (x.args ? f(JSON.stringify(x.args)) : '参数未知') +
                    ' ' +
                    f(x.status)
                )
              ]
        ),
        ...['R', 'M'].flatMap((prefix) => {
          const judged = row.grades.filter((g) => g.code.startsWith(prefix))
          const disabled = (item.omittedChecks || []).filter((g) => g.code.startsWith(prefix))
          if (!judged.length && !disabled.length) return []
          return [
            '',
            '**' + (prefix === 'R' ? '规则裁判' : 'LLM 裁判') + '**',
            '',
            ...judged.flatMap((g) => {
              const v = r.votes[voteKey(row.id, row.n, g.code)]
              return [
                '- ' +
                  g.code +
                  ' · ' +
                  layerOf(g) +
                  ' · ' +
                  (g.fault ? '异常' : g.pending ? '待核实' : g.pass ? '通过' : '失败') +
                  ' · ' +
                  f(g.name || g.label) +
                  (v ? ' · 人工' + (v.vote === 'up' ? '赞同' : '不赞同') : ''),
                ...(g.type === 'field' || g.value || g.name || g.turn
                  ? [
                      '  - ' +
                        (g.turn ? '第 ' + g.turn + ' 轮' : g.type === 'field' ? '最后一轮' : '整题') +
                        ' · ' +
                        f(g.type === 'field' ? fieldTitle(g) : g.value || g.label)
                    ]
                  : []),
                ...(g.basis || item.evidence ? ['  - 依据　' + f(g.basis || item.evidence)] : []),
                ...(g.proof ? ['  - 核对结果　' + f(g.proof)] : []),
                '  - 判词　' + f(g.reason || '未记录'),
                ...(g.reviews || []).flatMap((v, i) => [
                  '  - ' +
                    (i ? '独立复判' : '初判') +
                    ' · ' +
                    (v.fault ? '异常' : v.pass == null ? '待核实' : v.pass ? '通过' : '未过') +
                    ' · ' +
                    f(v.reason),
                  ...(v.attempts || []).map(
                    (a, i) =>
                      '    - ' +
                      (i ? '重试 ' + i : '请求') +
                      ' · 上限 ' +
                      a.budget +
                      ' · ' +
                      f(a.reason) +
                      (a.tokens != null ? ' · ' + a.tokens + ' token' : '')
                  ),
                  ...v.refs.map((x) => '    - ' + f(x.id) + '　' + f(x.text))
                ])
              ]
            }),
            ...disabled.map(
              (g) =>
                '- ' +
                g.code +
                ' · 已停用，未执行 · ' +
                f(g.name || g.label) +
                '　' +
                f(g.type === 'field' ? fieldTitle(g) : g.value || '')
            )
          ]
        }),
        '',
        ...row.output.split('\n').map((s) => '    ' + s)
      )
    }
  }
  return lines.join('\n') + '\n'
}
