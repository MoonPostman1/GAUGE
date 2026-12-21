import { inspectTool } from './trace.mjs'
import { readFileSync, createReadStream } from 'node:fs'
import { checkCompatibility, converse } from './agents.mjs'
import { requireThat } from './catalog.mjs'

let manifest, connection
async function readConnection() {
  let body = ''
  for await (const chunk of createReadStream(null, { fd: 3, encoding: 'utf8' })) body += chunk
  return JSON.parse(body)
}
export async function batchJudge() {
  connection ??= readConnection()
  return (await connection).judge
}
export function current(id) {
  manifest ??= JSON.parse(readFileSync(process.env.STUDIO_MANIFEST, 'utf8'))
  const c = manifest.cases.find((x) => x.id === id)
  requireThat(c, '运行清单中没有该用例')
  return c
}
export async function evaluateCase(c, link, signal) {
  const { a, token, readKey } = link
  checkCompatibility(a, [c])
  const { turns, observations } = await converse(a, token, c.question.split('\n'), signal, c.checks, readKey)
  const messages = turns.map((t, i) => '第 ' + (i + 1) + ' 轮 · 用户\n' + t.query + '\n助手\n' + t.reply)
  const proof = {}
  const checks = c.checks
    .filter((r) => r.type !== 'semantic')
    .map((r) => {
      let pass, reason
      if (r.type.startsWith('tool')) {
        const item = inspectTool(r, turns)
        observations[r.code] = { ...item, turn: r.turn }
        proof[r.code] = item.proof
        pass = item.status === 'pass'
        reason = { pending: '待核实', pass: '已验证', fail: '未满足' }[item.status] + ' · ' + item.proof
      } else if (r.type === 'field') {
        const item = observations[r.code]
        requireThat(item, '业务核验记录不完整')
        pass = item.status === 'pass'
        proof[r.code] = item.proof + (item.ms == null ? '' : ' · 回查 ' + item.ms + ' ms')
        reason =
          { pending: '待核实', error: '回查异常', pass: '已验证', fail: '未满足' }[item.status] +
          ' · ' +
          item.proof
      } else {
        requireThat(['include', 'exclude'].includes(r.type), '检查方式无效')
        const hits = turns.flatMap((v, i) =>
          (!r.turn || r.turn === i + 1) && v.reply.includes(r.value) ? [i + 1] : []
        )
        pass = r.type === 'include' ? hits.length > 0 : hits.length === 0
        proof[r.code] = hits.length
          ? '命中回复　' + hits.map((i) => '第 ' + i + ' 轮').join('、')
          : '所查回复均未命中该文字'
        reason = (pass ? '已验证' : '未满足') + ' · ' + r.label
      }
      return { pass, score: pass ? 1 : 0, reason }
    })
  return {
    output: messages.join('\n\n'),
    metadata: { case_id: c.id, checks, turns, messages, proof, observations }
  }
}
export default class Provider {
  id() {
    return 'agent-eval-studio'
  }
  async callApi(prompt, context, options) {
    try {
      const c = current(context.vars.case_id)
      requireThat(prompt.trim() === c.id, '批次或用例不匹配')
      connection ??= readConnection()
      const link = await connection
      requireThat(
        link.a.id === manifest.agent.id && link.a.revision === manifest.agent.revision,
        'Agent 版本与快照不符'
      )
      return await evaluateCase(c, link, options?.abortSignal)
    } catch (e) {
      const why = String(e.message)
        .split('\n')[0]
        .replace(/[a-zA-Z0-9_-]{24,}/g, '[已隐藏]')
        .slice(0, 170)
      return { error: '用例执行异常 · ' + why, metadata: { turns: e.turns || [] } }
    }
  }
}
