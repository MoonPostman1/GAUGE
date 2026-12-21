import { requireThat } from './catalog.mjs'
import { setTimeout as pause } from 'node:timers/promises'
export function modelConfig(link) {
  requireThat(link?.a.type === 'openai', '请先接入一个 OpenAI 兼容模型')
  return { url: link.a.url, model: link.a.model, key: link.token }
}
export async function requestJSON(config, system, data, mode, attempts = []) {
  requireThat(config?.url && config?.model, mode + '服务未配置')
  const { model, key, url } = config
  const grading = mode === '判分'
  const messages = [
    { role: 'system', content: system },
    { role: 'user', content: JSON.stringify(data) }
  ]
  let budget = grading ? 2048 : 12000
  // Only retry judge transport/format failures. Never replay a target action.
  for (let i = 0; ; i++) {
    const attempt = { budget }
    attempts.push(attempt)
    let retry = true,
      delay = 500 * 2 ** i
    let response
    try {
      response = await fetch(url, {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(grading ? 60000 : 120000),
        headers: { ...(key ? { Authorization: 'Bearer ' + key } : {}), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          temperature: 0,
          max_tokens: budget,
          response_format: { type: 'json_object' },
          messages
        })
      })
    } catch (err) {
      attempt.reason = err.name === 'TimeoutError' ? '请求超时' : '服务无法连接'
    }
    if (response && !response.ok) {
      attempt.reason = '服务返回 HTTP ' + response.status
      retry = [408, 429, 500, 502, 503, 504].includes(response.status)
      const after = response.headers.get('retry-after')
      if (after) {
        const ms = /^\d+$/.test(after) ? Number(after) * 1000 : Date.parse(after) - Date.now()
        if (Number.isFinite(ms)) delay = Math.max(delay, ms)
        if (delay > 10000) retry = false
      }
      await response.body?.cancel().catch(() => {})
    } else if (response) {
      try {
        const doc = await response.json()
        const choice = doc.choices[0]
        if (Number.isSafeInteger(doc.usage?.completion_tokens)) attempt.tokens = doc.usage.completion_tokens
        if (choice.finish_reason === 'length') {
          attempt.reason = '输出达到上限被截断'
          budget = Math.min(8192, budget * 2)
        } else if (choice.finish_reason && choice.finish_reason !== 'stop') {
          retry = false
          attempt.reason = '生成提前结束'
        } else {
          const text = choice.message.content
          const result = JSON.parse(key ? text.replaceAll(key, '[已隐藏]') : text)
          if (
            grading &&
            (![true, false, null].includes(result?.pass) ||
              typeof result.reason !== 'string' ||
              !result.reason.trim())
          )
            throw Error()
          attempt.reason = '返回完整'
          return result
        }
      } catch {
        attempt.reason = '结果格式无效或返回不完整'
        budget = Math.max(budget, 4096)
      }
    }
    if (!grading || !retry || i >= 2) throw Error(mode + attempt.reason)
    await pause(delay)
  }
}
