import { createServer } from 'node:http'
import { isAbsolute, join } from 'node:path'
import { existsSync, fstatSync, readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { requireThat, uid, clean } from './catalog.mjs'
import { markdown } from './export.mjs'
import { openProject } from './project.mjs'
// Only the parent app (or its isolated test host) owns the workspace and process lifetime.
const base = process.env.STUDIO_HOME
const pipe = (fd) => {
  const info = fstatSync(fd)
  return info.isFIFO() || info.isSocket()
}
if (process.argv[2] !== '--desktop' || !base || !isAbsolute(base) || !pipe(0) || !pipe(1)) {
  console.error('请从「应用程序」打开 GAUGE.app。')
  process.exit(1)
}
const session = randomUUID()
const cookie = 'gauge_session=' + session
mkdirSync(base, { recursive: true, mode: 0o700 })
const index = join(base, 'projects.json')
const projects = existsSync(index) ? JSON.parse(readFileSync(index, 'utf8')) : []
const active = new Map()
let running = 0
function onActivity(delta) {
  running += delta
  if (!process.stdin.readableEnded) console.log('GAUGE_RUNNING ' + running)
}
const listProjects = () => projects.map(({ id, name, environment }) => ({ id, name, environment }))
function update(id, body) {
  const name = clean(body.name, 48)
  requireThat(name && !projects.some((p) => p.name === name && id !== p.id), '请填写一个不重复的项目名称')
  const profile = {
    id,
    name,
    environment: clean(body.environment, 60) || '测试环境',
    context: clean(body.context, 3000),
    constraints: clean(body.constraints, 2000),
    examples: clean(body.examples, 3000),
    contract: clean(body.contract, 5000)
  }
  const previous = projects.find((p) => p.id === id)
  if (previous) Object.assign(previous, profile)
  else projects.push(profile)
  writeFileSync(index + '.next', JSON.stringify(projects), { mode: 0o600 })
  renameSync(index + '.next', index)
  return { ...profile }
}
function createProject(body) {
  return update(uid('project'), body)
}
function project(url) {
  const id = url.searchParams.get('project')
  const profile = projects.find((p) => p.id === id)
  requireThat(profile && /^project-[a-f0-9]{16}$/.test(id), '请选择有效项目')
  if (!active.has(id))
    active.set(
      id,
      openProject(join(base, id), profile, (body) => update(id, body), onActivity)
    )
  return active.get(id)
}
let address
const server = createServer(async (req, res) => {
  const end = (body, mime = 'application/json') => {
    res.setHeader('Content-Type', mime + '; charset=utf-8')
    res.end(typeof body === 'string' ? body : JSON.stringify(body))
  }
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'none'; style-src 'self'; script-src 'self'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
  )
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'no-referrer')
  try {
    requireThat('http://' + req.headers.host === address, '仅限本机使用')
    const url = new URL(req.url, address),
      route = url.pathname
    // Bootstrap the nonpersistent WebKit session without putting secrets in the URL.
    if (req.method === 'GET' && route === '/' && req.headers['x-gauge-session'] === session) {
      res.setHeader('Set-Cookie', cookie + '; HttpOnly; SameSite=Strict; Path=/')
    } else if (!req.headers.cookie?.split(/;\s*/).includes(cookie)) {
      res.statusCode = 403
      return end({ error: '请从 GAUGE.app 打开评测台' })
    }
    const id = url.searchParams.get('id'),
      b = url.searchParams.get('baseline')
    if (req.method === 'GET') {
      if (route === '/api/health') return end({ app: 'agent-eval-studio', ok: true })
      if (route === '/api/projects') return end(listProjects())
      if (route.startsWith('/api/')) {
        const p = project(url)
        if (route === '/api/state') return end(p.overview())
        if (route === '/api/progress') return end({ current: p.progress() })
        if (route === '/api/log')
          return end(p.logs(id, url.searchParams.get('case'), url.searchParams.get('n')))
        if (route === '/api/report') return end(p.report(id, b))
        if (route === '/api/export') {
          const report = p.report(id, b)
          res.setHeader('Content-Disposition', 'attachment; filename="Evaluation-' + report.id + '.md"')
          return end(markdown(report), 'text/markdown')
        }
      }
      const file = {
        '/evidence.mjs': ['evidence.mjs', 'text/javascript'],
        '/projects.js': ['projects.js', 'text/javascript'],
        '/': ['index.html', 'text/html'],
        '/flow-view.js': ['flow-view.js', 'text/javascript'],
        '/criteria.mjs': ['criteria.mjs', 'text/javascript'],
        '/release.js': ['release.js', 'text/javascript'],
        '/assessment.js': ['assessment.js', 'text/javascript'],
        '/widgets.js': ['widgets.js', 'text/javascript'],
        '/panels.js': ['panels.js', 'text/javascript'],
        '/instruments.js': ['instruments.js', 'text/javascript'],
        '/console.css': ['console.css', 'text/css'],
        '/app.js': ['app.js', 'text/javascript'],
        '/protocols.mjs': ['protocols.mjs', 'text/javascript'],
        '/features.css': ['features.css', 'text/css'],
        '/style.css': ['style.css', 'text/css']
      }[route]
      if (file) return end(readFileSync(join(import.meta.dirname, file[0]), 'utf8'), file[1])
    }
    if (req.method === 'POST' && route.startsWith('/api/')) {
      requireThat(
        req.headers['x-eval'] === 'studio' &&
          (!req.headers.origin || req.headers.origin === 'http://' + req.headers.host),
        '请求来源无效'
      )
      const bytes = []
      let count = 0
      for await (const chunk of req) {
        count += chunk.length
        requireThat(count < 8e6, '请求内容太大')
        bytes.push(chunk)
      }
      const body = JSON.parse(Buffer.concat(bytes).toString('utf8'))
      if (route === '/api/projects') return end(createProject(body))
      return end(await project(url).api(route.slice(5), body))
    }
    res.statusCode = 404
    end({ error: '页面不存在' })
  } catch (e) {
    res.statusCode = 400
    end({ error: clean(e.message, 260).replace(/sk-\w+/g, '[隐藏]') })
  }
})
server.listen(0, '127.0.0.1', () => {
  const port = server.address().port
  address = 'http://127.0.0.1:' + port
  process.stdin.on('end', () => server.close())
  process.stdin.resume()
  console.log('GAUGE_READY ' + port + ' ' + session)
})
