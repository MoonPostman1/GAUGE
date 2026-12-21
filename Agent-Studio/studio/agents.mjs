import { traceOf, mask } from './trace.mjs'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { readFileSync, existsSync, writeFileSync, renameSync } from 'node:fs'
import { inspectField, readField, validPath, detailPath } from './evidence.mjs'
import { address, protocols, defaultPath, template, mismatch } from './protocols.mjs'
import { keyStore, macKeychain } from './keychain.mjs'

const check = (ok, message) => {
  if (!ok) throw Error(message)
}
const trim = (s) => (typeof s === 'string' ? s.trim() : '')
const json = (s, label) => {
  check(typeof s === 'string' && s.length <= 16000, label + '最多 16000 字')
  let obj
  try {
    obj = JSON.parse(s)
  } catch {
    throw Error(label + '不是有效的 JSON')
  }
  check(obj && typeof obj === 'object' && !Array.isArray(obj), label + '需要 JSON 对象')
  check(
    !/"(?:authorization|x-api-key|api[-_]?key|access[-_]?token|password|secret)"\s*:|\b(?:sk|app)-[a-z0-9_-]{16,}/i.test(
      JSON.stringify(obj)
    ),
    '请移除 JSON 中的密钥，使用专用鉴权栏'
  )
  return obj
}
function fieldPath(s) {
  const text = trim(s)
  check(
    text.length <= 160 && /^[\w\u4e00-\u9fff-]+(?:\.[\w\u4e00-\u9fff-]+)*$/.test(text),
    '请用点号分隔字段，例如 data.results.0.text'
  )
  return text
}
function readPath(obj, path) {
  for (const k of path.split('.')) obj = obj != null && Object.hasOwn(obj, k) ? obj[k] : undefined
  return obj
}
export function profile(input, previous) {
  const { type } = input,
    name = trim(input.name)
  check(Object.hasOwn(protocols, type), '请选择接入协议')
  check(name && name.length <= 50, '请填写 1 至 50 字的 Agent 名称')
  check(trim(input.url).length <= 1024, '地址过长')
  const url = address(type, trim(input.url))
  const auth =
    type === 'http' ? input.auth || 'none' : type === 'openai' && input.auth === 'none' ? 'none' : 'bearer'
  check(['none', 'bearer', 'apiKey'].includes(auth), '不支持的鉴权方式')
  const a = {
    id: previous?.id || 'agent-' + randomUUID(),
    name,
    type,
    url,
    auth,
    revision: (previous?.revision || 0) + 1
  }
  if (type === 'http') {
    a.body = json(input.body ?? template, '请求体')
    const values = (obj) =>
      typeof obj === 'string'
        ? [obj]
        : obj && typeof obj === 'object'
          ? Object.values(obj).flatMap(values)
          : []
    const placeholders = values(a.body).join('\n')
    check(/\{\{(?:query|messages)\}\}/.test(placeholders), '请求体要包含 {{query}} 或 {{messages}}')
    check(!/"[^"]*\{\{[^"]*":/.test(JSON.stringify(a.body).replace(/\\"/g, '')), '占位符只能写在 JSON 值中')
    const tokens = JSON.stringify(a.body).match(/\{\{[^}]*\}\}/g) || []
    check(
      tokens.every((k) => ['{{query}}', '{{messages}}', '{{session}}', '{{conversation_id}}'].includes(k)),
      '请求体含未知占位符'
    )
    a.text = input.text === true
    check(
      !input.sessionPath || (!a.text && placeholders.includes('{{conversation_id}}')),
      '返回会话 ID 需要 JSON 回答，请在模板中加入 {{conversation_id}}'
    )
    if (input.sessionPath) a.sessionPath = fieldPath(input.sessionPath)
    check(!placeholders.includes('{{conversation_id}}') || a.sessionPath, '请填写返回的会话 ID 字段')
  } else if (type === 'openai') {
    a.model = trim(input.model)
    check(a.model && a.model.length <= 160, '请填写服务端提供的模型名称')
  } else {
    a.inputs = json(input.inputs || '{}', 'Dify 输入变量')
    if (type === 'workflow') {
      a.variable = trim(input.variable) || 'query'
      check(/^[\w-]{1,64}$/.test(a.variable), '请填写工作流开始节点的输入变量')
    }
  }
  if ((type === 'http' && !a.text) || type === 'workflow') a.path = fieldPath(input.path ?? defaultPath(type))
  if (trim(input.tracePath)) {
    check(!a.text && validPath(trim(input.tracePath)), '请用 JSON 响应和合法的工具数组路径')
    a.tracePath = trim(input.tracePath)
  }
  check(!trim(input.lookupToken) || trim(input.lookupURL), '填写独立回查密钥时，请一并填写只读 GET 地址')
  if (trim(input.lookupURL)) {
    a.lookupURL = trim(input.lookupURL)
    check(
      a.lookupURL.length < 1800 &&
        !a.lookupURL.includes('#') &&
        !/[{}]/.test(a.lookupURL.replace(/\{\{(?:session|id|conversation_id)\}\}/g, '')),
      '回查支持 {{session}}、{{id}} 和 {{conversation_id}}'
    )
    check(!/^https?:\/\/[^/?#]*[{}]/i.test(a.lookupURL), '回查域名不可使用占位符')
    const target = address('http', a.lookupURL.replace(/\{\{\w+\}\}/g, 'example'))
    a.lookupAuth = input.lookupAuth || 'none'
    check(['none', 'same', 'bearer'].includes(a.lookupAuth), '回查鉴权方式无效')
    if (a.lookupAuth === 'same')
      check(new URL(target).origin === new URL(a.url).origin, '只能对同源接口复用鉴权')
    if (a.lookupURL.includes('{{id}}')) {
      check(validPath(trim(input.lookupIdPath)), '请填写回查所需的业务 ID 响应路径')
      a.lookupIdPath = trim(input.lookupIdPath)
    }
  }
  return a
}
export function checkCompatibility(a, cases) {
  for (const c of cases) {
    const reason = mismatch(a, c)
    check(!reason, c.id + ' ' + reason)
  }
}

// Only the opt-in flag is stored in agents.json. Never return credentials in a profile.
export function registry(home, vault = macKeychain()) {
  const file = join(home, 'agents.json'),
    keys = new Map(),
    store = keyStore(home, vault)
  let list = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : []
  for (const a of list) if (a.remember === true) keys.set(a.id, store.read(a))
  const commit = (next) => {
    writeFileSync(file + '.next', JSON.stringify(next), { mode: 0o600 })
    renameSync(file + '.next', file)
    list = next
  }
  const status = (a) => {
    const pair = keys.get(a.id)
    return {
      ...a,
      ready: (a.auth === 'none' || !!pair?.token) && (a.lookupAuth !== 'bearer' || !!pair?.readKey),
      keyProblem: pair?.problem
    }
  }
  function prepare(input) {
    const prev = list.find((x) => x.id === input.id)
    check(!input.id || (prev && input.revision === prev.revision), '配置已变化，请刷新后重试')
    const a = profile(input, prev)
    check(!list.some((x) => x.id !== a.id && x.name === a.name), '此名称已使用，请更换名称')
    const same = prev && prev.url === a.url && prev.type === a.type && prev.auth === a.auth
    const pair = keys.get(a.id)
    const token = a.auth === 'none' ? '' : trim(input.token) || (same && pair?.token)
    check(
      a.auth === 'none' || (token && /^[\x21-\x7e]{1,4096}$/.test(token)),
      '请填写 API 密钥。修改地址、协议或鉴权方式后需要重新输入'
    )
    check(
      !token || token.length < 8 || !JSON.stringify(a).includes(token),
      '请勿在名称、地址或请求体中重复填写密钥'
    )
    let readKey = ''
    if (a.lookupAuth === 'bearer') {
      readKey = trim(input.lookupToken) || (prev?.lookupURL === a.lookupURL && pair?.readKey)
      check(readKey && /^[\x21-\x7e]{1,4096}$/.test(readKey), '请填写回查密钥。修改回查地址后需要重新输入')
      check(readKey.length < 8 || !JSON.stringify(a).includes(readKey), '请勿把回查密钥填在地址或其他字段中')
    }
    return { a, prev, token, readKey }
  }
  return {
    keychainAvailable: !!vault,
    all: () => list.map(status),
    retry(id) {
      const a = list.find((x) => x.id === id)
      check(a?.remember && keys.get(id)?.problem, '没有需要重新读取的密钥')
      const result = store.read(a)
      keys.set(id, result)
      return { ok: !result.problem }
    },
    save(input) {
      const { a, prev, token, readKey } = prepare(input)
      if (token || readKey) a.remember = (input.remember ?? prev?.remember) === true
      const pair = { token, readKey }
      store.update(prev, a, pair, () => commit([...list.filter((x) => x.id !== a.id), a]))
      keys.set(a.id, pair)
      return { id: a.id }
    },
    remove(id) {
      const prev = list.find((x) => x.id === id)
      check(prev, '没有找到可移除的连接')
      store.update(prev, null, null, () => commit(list.filter((x) => x.id !== id)))
      keys.delete(id)
      return { ok: true }
    },
    async probe(input) {
      const { a, token, readKey } = prepare(input)
      const query = trim(input.query) || '请只回复「连接成功」。'
      check(query.length <= 1200, '测试消息最多 1200 字')
      const { turns } = await converse(a, token, [query], AbortSignal.timeout(30000), [], readKey)
      return { answer: turns[0].reply, ms: turns[0].ms }
    },
    resolve(id, revision) {
      const a = list.find((x) => x.id === id)
      check(a && (revision == null || revision === a.revision), 'Agent 已移除或变更，请刷新并重新选择')
      const connection = status(a)
      check(connection.ready, '请先在 Agent 接入中读取或填写密钥')
      return { a: connection, token: keys.get(id)?.token || '', readKey: keys.get(id)?.readKey || '' }
    }
  }
}
function substitute(obj, ctx) {
  if (typeof obj === 'string') {
    if (obj === '{{messages}}') return ctx.messages
    return obj.replace(/\{\{(query|session|conversation_id|messages)\}\}/g, (_, k) =>
      k === 'messages' ? JSON.stringify(ctx[k]) : ctx[k]
    )
  }
  if (Array.isArray(obj)) return obj.map((x) => substitute(x, ctx))
  if (obj && typeof obj === 'object')
    return Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, substitute(v, ctx)]))
  return obj
}
export function payload(a, ctx) {
  if (a.type === 'http') return substitute(a.body, ctx)
  if (a.type === 'openai') return { model: a.model, messages: ctx.messages, stream: false }
  if (a.type === 'workflow')
    return { inputs: { ...a.inputs, [a.variable]: ctx.query }, response_mode: 'blocking', user: ctx.session }
  return {
    inputs: a.inputs,
    query: ctx.query,
    user: ctx.session,
    response_mode: 'streaming',
    ...(ctx.conversation_id ? { conversation_id: ctx.conversation_id } : {})
  }
}
function parse(s) {
  try {
    return JSON.parse(s)
  } catch {
    throw Error('响应不是有效的 JSON，请检查地址和返回格式')
  }
}
function difyStream(raw) {
  // Keep workflow output available in memory only for explicit field checks.
  let outputs, metadata
  const tools = [],
    events = new Map()
  let answer = '',
    conversation_id = '',
    ended = false,
    agent = false
  for (const line of raw.split(/\r?\n/)) {
    if (!line.startsWith('data:')) continue
    const value = line.slice(5).trim()
    if (!value || value === '[DONE]' || value === 'ping') continue
    const e = parse(value)
    if (typeof e.conversation_id === 'string') conversation_id = e.conversation_id
    check(!['error', 'workflow_paused'].includes(e.event), 'Dify 报错或需要人工输入，未取得完整回答')
    if (e.event === 'workflow_finished')
      check(!e.data?.status || e.data.status === 'succeeded', 'Dify 流程未成功完成')
    if (e.event === 'workflow_finished') outputs = e.data?.outputs
    if (e.event === 'agent_thought' && e.tool) {
      const id = e.id ?? e.position ?? events.size
      events.set(id, { name: e.tool, input: e.tool_input ?? events.get(id)?.input })
      if (e.observation != null) tools.push({ name: e.tool, observation: e.observation })
    }
    if (e.event === 'node_finished' && e.data?.node_type === 'tool')
      events.set(e.data.id ?? events.size, {
        name: e.data.tool_name || e.data.title,
        input: e.data.inputs,
        status: e.data.status
      })
    if (e.event === 'agent_message') {
      agent = true
      answer += e.answer || ''
    }
    if (e.event === 'message') answer = agent && e.answer ? e.answer : answer + (e.answer || '')
    if (e.event === 'message_replace') answer = e.answer || ''
    if (e.event === 'message_end') {
      metadata = e.metadata
      ended = true
      break
    }
  }
  check(ended, 'Dify 响应中断，未收到 message_end')
  return {
    answer,
    conversation_id,
    tools,
    tool_calls: [...events.values()],
    trace_complete: events.size > 0,
    ...(outputs !== undefined ? { outputs } : {}),
    ...(metadata !== undefined ? { metadata } : {})
  }
}
function extract(a, raw, dataOnly) {
  if (a.type === 'http' && a.text) return { answer: raw }
  const o = a.type === 'dify' && /^(?:data:|event:)/m.test(raw) ? difyStream(raw) : parse(raw)
  check(
    o && !o.error && !['error', 'workflow_paused'].includes(o.event),
    '接口返回错误或任务暂停，请查看服务端记录'
  )
  if (dataOnly && a.type === 'openai' && o.choices?.[0]?.finish_reason === 'tool_calls')
    return { answer: '', data: o }
  if (a.type === 'openai') {
    const choice = o.choices?.[0]
    check(!choice?.finish_reason || choice.finish_reason === 'stop', '模型输出不完整或需要继续调用工具')
    return { answer: choice?.message?.content, data: o }
  }
  if (a.type === 'dify') return { ...o, data: o }
  if (a.type === 'workflow') check(o.data?.status === 'succeeded', 'Dify 工作流未成功完成')
  return {
    data: o,
    answer: readPath(o, a.path),
    conversation_id: a.sessionPath ? readPath(o, a.sessionPath) : ''
  }
}
async function post(a, token, ctx, signal, dataOnly = false) {
  const headers = { 'Content-Type': 'application/json' }
  if (a.auth === 'bearer') headers.Authorization = 'Bearer ' + token
  if (a.auth === 'apiKey') headers['X-API-Key'] = token
  let raw = ''
  try {
    const r = await fetch(a.url, {
      method: 'POST',
      body: JSON.stringify(payload(a, ctx)),
      headers,
      redirect: 'error',
      signal
    })
    if (!r.ok) {
      await r.body?.cancel()
      throw new Error(
        '接口返回 HTTP ' +
          r.status +
          ([401, 403].includes(r.status)
            ? '，请核对密钥及授权'
            : r.status === 404
              ? '，请核对接口路径'
              : r.status === 429
                ? '，请稍后再试'
                : '')
      )
    }
    const decoder = new TextDecoder()
    let len = 0
    for await (const part of r.body) {
      len += part.length
      check(len <= 4 * 1024 * 1024, '响应超过 4 MB，未使用截断结果判分')
      raw += decoder.decode(part, { stream: true })
    }
    raw += decoder.decode()
  } catch (e) {
    if (signal.aborted) throw Error('请求超时或已停止')
    if (/^接口返回 HTTP|^响应超过/.test(e.message)) throw e
    throw Error('连接失败，请检查网络、证书与接口地址。评测台不会自动跟随重定向')
  }
  const o = extract(a, raw, dataOnly)
  if (dataOnly && o.data && (typeof o.answer !== 'string' || !o.answer.trim()))
    return { ...o, answer: '[结构化响应，无文本答复]' }
  check(typeof o.answer === 'string' && o.answer.trim(), '未找到非空文本回答，请核对响应字段')
  return o
}
async function lookup(a, res, ctx, token, readKey, signal) {
  const values = {
    id: readField(res.data, a.lookupIdPath),
    session: ctx.session,
    conversation_id: ctx.conversation_id
  }
  let absent = false
  const url = a.lookupURL.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    const v = values[key]
    if (
      !['number', 'string'].includes(typeof v) ||
      !String(v).trim() ||
      String(v).length > 400 ||
      /^\.\.?$/.test(v)
    )
      absent = true
    return encodeURIComponent(v)
  })
  if (absent) return { missing: true }
  const base = new URL(a.lookupURL.replace(/\{\{\w+\}\}/g, 'example'))
  if (new URL(url).origin !== base.origin) throw Error('回查地址异常')
  const headers = { Accept: 'application/json' }
  if (a.lookupAuth === 'same' && token) {
    if (a.auth === 'apiKey') headers['X-API-Key'] = token
    else headers.Authorization = 'Bearer ' + token
  }
  if (a.lookupAuth === 'bearer') headers.Authorization = 'Bearer ' + readKey
  const r = await fetch(url, { method: 'GET', redirect: 'error', signal, headers })
  if (!r.ok) {
    await r.body?.cancel()
    throw Error('回查返回 HTTP ' + r.status)
  }
  const chunks = []
  let len = 0
  for await (const chunk of r.body) {
    if ((len += chunk.length) > 4 * 1024 * 1024) throw Error('回查响应过大')
    chunks.push(chunk)
  }
  return { data: JSON.parse(Buffer.concat(chunks).toString()) }
}
export function usageOf(data) {
  const usage = data?.usage ?? data?.metadata?.usage ?? data?.data
  const tokens = usage?.total_tokens
  const price = usage?.total_price ?? usage?.total_cost ?? usage?.cost
  const currency = usage?.currency
  const known =
    (typeof price === 'number' || (typeof price === 'string' && /^\d+(\.\d+)?$/.test(price))) &&
    Number.isFinite(+price) &&
    +price >= 0 &&
    typeof currency === 'string' &&
    /^[A-Z]{3}$/.test(currency)
  return {
    ...(Number.isSafeInteger(tokens) && tokens >= 0 ? { tokens } : {}),
    ...(known ? { cost: +price, currency } : {})
  }
}
// Only explicitly selected paths can enter the judge context or the saved run.
// Preserve a whole list, or record why it could not safely be used.
export function businessEvidence(checks, data, turn, secrets = []) {
  const paths = new Set(
    checks
      .filter(
        (r) => r.type === 'semantic' && r.enabled !== false && r.businessPath && (!r.turn || r.turn === turn)
      )
      .map((r) => r.businessPath)
  )
  const business = []
  let serial = 0,
    total = 0
  for (const path of paths) {
    const value = detailPath(path) ? readField(data, path) : undefined
    const list = Array.isArray(value) ? value : [value]
    const entry = { path, rows: [] }
    business.push(entry)
    if (
      !list.length ||
      value == null ||
      value === '' ||
      (typeof value === 'object' && !Object.keys(value).length)
    ) {
      entry.warning = '业务明细缺失或为空'
      continue
    }
    if (list.length > 60 || JSON.stringify(value).length > 16000) {
      entry.warning = '业务明细过长，请选择更具体的字段'
      continue
    }
    for (const row of list) {
      const clean = JSON.stringify(mask(row, secrets)).replace(/\b1[3-9]\d{9}\b/g, '[手机号]')
      const text = '第 ' + turn + ' 轮 · ' + path + ' · ' + clean
      if (
        text.length > 500 ||
        total + text.length > 16000 ||
        !clean ||
        clean === 'null' ||
        clean === '"[已隐藏]"'
      ) {
        entry.rows = []
        entry.warning = '明细不完整、已隐藏或超长，请缩小字段范围'
        break
      }
      total += text.length
      entry.rows.push({ id: 'B' + turn + '.' + ++serial, text })
    }
  }
  return business.length ? { business } : {}
}
export async function converse(a, token, queries, signal, checks = [], readKey = '') {
  const observations = {}
  const traceEnabled = a.tracePath || checks.some((r) => r.type.startsWith('tool'))
  const dataOnly =
    checks.length > 0 &&
    checks.every(
      (r) =>
        r.type === 'field' ||
        r.type.startsWith('tool') ||
        ((traceEnabled || r.businessPath) && r.type === 'semantic')
    )
  let offset = 0

  const ctx = { session: 'eval-' + randomUUID(), messages: [], conversation_id: '' },
    turns = []
  for (const [index, query] of queries.entries()) {
    ctx.query = query
    ctx.messages.push({ role: 'user', content: query })
    const start = Date.now()
    try {
      const timeout = AbortSignal.timeout(100000)
      const res = await post(a, token, ctx, signal ? AbortSignal.any([timeout, signal]) : timeout, dataOnly)
      if (index < queries.length - 1 && (a.type === 'dify' || a.sessionPath))
        check(typeof res.conversation_id === 'string' && res.conversation_id, '缺少下一轮所需的会话 ID')
      ctx.conversation_id = res.conversation_id || ''
      const reply = [token, readKey]
        .reduce((s, k) => (k ? s.replaceAll(k, '[已隐藏]') : s), res.answer)
        .replace(/\b(?:sk-|Bearer )[\w-]{8,}/gi, '[已隐藏]')
      check(
        reply.length <= 40000 && turns.reduce((s, t) => s + t.reply.length, 0) + reply.length <= 40000,
        '回答过长，未使用截断内容判分'
      )
      const rules = checks.filter((r) => r.type === 'field' && (r.turn || queries.length) === index + 1)
      let verified
      if (rules.some((r) => r.origin === 'lookup' && r.path)) {
        const started = Date.now()
        try {
          const timeout = AbortSignal.timeout(20000)
          verified = await lookup(
            a,
            res,
            ctx,
            token,
            readKey,
            signal ? AbortSignal.any([signal, timeout]) : timeout
          )
        } catch (e) {
          verified = { error: /^回查/.test(e.message) ? e.message : '回查失败，请核对网络、超时及 JSON 格式' }
        }
        verified.ms = Date.now() - started
      }
      for (const r of rules) {
        const read = r.origin === 'lookup'
        let proof
        if (!r.path) proof = inspectField(r, null, index + 1)
        else if (read && verified?.error) proof = { status: 'error', proof: verified.error }
        else if (read && verified?.missing)
          proof = { status: 'pending', proof: '缺少用于关联本次操作的业务 ID 或会话号' }
        else proof = inspectField(r, read ? verified?.data : res.data, index + 1, [token, readKey])
        observations[r.code] = { ...proof, turn: index + 1, ...(read && verified ? { ms: verified.ms } : {}) }
      }
      ctx.messages.push({ role: 'assistant', content: reply })
      const trace = traceEnabled ? traceOf(a, res.data, index + 1, offset, [token, readKey]) : undefined
      offset += trace?.calls.length || 0
      const business = businessEvidence(checks, res.data, index + 1, [token, readKey])
      turns.push({
        query,
        reply,
        ms: Date.now() - start,
        ...(trace ? { trace } : {}),
        ...business,
        ...usageOf(res.data)
      })
    } catch (e) {
      const error = Error('第 ' + (index + 1) + ' 轮 · ' + e.message)
      error.turns = turns
      throw error
    }
  }
  return checks.length ? { turns, observations } : { turns }
}
