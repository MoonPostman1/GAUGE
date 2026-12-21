export const protocols = {
  http: '通用 HTTP',
  openai: 'OpenAI 兼容',
  dify: 'Dify 对话 / Agent',
  workflow: 'Dify 工作流'
}
export const portable = (c) => c?.kind === 'custom' && c.checks.some((r) => r.enabled !== false)
export function mismatch(a, c) {
  if (!a) return '未选择被测 Agent'
  if (!portable(c)) return '请先启用判分项'
  const rules = c.checks.filter((r) => r.enabled !== false)
  if (rules.every((r) => r.layer === 'diagnostic')) return '请至少启用一条红线或成功必需项'
  if (a.text && rules.some((r) => r.type.startsWith('tool'))) return '纯文本无法核验工具，请使用 JSON 接口'
  if (a.text && rules.some((r) => r.businessPath)) return '业务明细需要 JSON 接口'
  if (rules.some((r) => r.type === 'field' && r.origin === 'lookup' && r.path) && !a.lookupURL)
    return '请先在连接中配置只读回查接口'
  if (c.question.includes('\n')) {
    if (a.type === 'workflow') return '是多轮题，Dify 工作流仅支持单轮题'
    if (a.type === 'http') {
      const body = JSON.stringify(a.body)
      if (
        !body.includes('{{session}}') &&
        !body.includes('{{messages}}') &&
        !(body.includes('{{conversation_id}}') && a.sessionPath)
      )
        return '是多轮题，请配置消息历史或会话标识'
    }
  }
  return ''
}
export const agentTitle = (a) => (a?.id ? a.name + ' · v' + a.revision : '未选择连接')
export const template = '{\n  "query": "{{query}}",\n  "session_id": "{{session}}"\n}'
export const defaultPath = (type) => (type === 'workflow' ? 'data.outputs.text' : 'answer')
export function address(type, raw) {
  let u
  try {
    u = new URL(raw.trim())
  } catch {
    throw Error('请填写完整的 http:// 或 https:// 地址')
  }
  if (
    !['http:', 'https:'].includes(u.protocol) ||
    u.username ||
    u.password ||
    u.hash ||
    [...u.searchParams.keys()].some((k) => /key|token|auth|secret|password|signature|^sig$/i.test(k))
  )
    throw Error('地址只支持 HTTP(S)，请把密钥放在鉴权栏，移除凭据和锚点')
  const suffix = { openai: '/chat/completions', dify: '/chat-messages', workflow: '/workflows/run' }[type]
  if (suffix) {
    let path = u.pathname.replace(/\/+$/, '') || '/v1'
    if (!path.endsWith(suffix)) path += suffix
    u.pathname = path
  }
  return u.href
}
