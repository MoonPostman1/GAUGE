import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { root } from './catalog.mjs'
import { startDesktop } from './desktop-fixture.mjs'

function workspace(t) {
  const tmp = join(root, '.tmp')
  mkdirSync(tmp, { recursive: true })
  const dir = mkdtempSync(join(tmp, 'desktop-test-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return join(dir, 'data')
}

test('仅允许桌面宿主启动，拒绝直接运行并且不创建项目目录', (t) => {
  const home = workspace(t)
  for (const args of [[], ['--open'], ['--desktop']]) {
    const env = { ...process.env, STUDIO_HOME: args[0] === '--desktop' ? '' : home }
    const result = spawnSync(process.execPath, [join(root, 'studio/server.mjs'), ...args], {
      env, encoding: 'utf8', timeout: 6000
    })
    assert.equal(result.status, 1)
    assert.match(result.stderr, /GAUGE\.app/)
    assert.equal(existsSync(home), false)
  }
})

test('独立会话拒绝外部读取与写入，重启沿用原项目且旧会话失效', async (t) => {
  const home = workspace(t)
  const host = await startDesktop(home)
  let id
  try {
    for (const path of ['/', '/app.js', '/api/projects']) {
      const response = await fetch(host.base + path)
      assert.equal(response.status, 403)
      assert.equal(response.headers.has('set-cookie'), false)
    }
    const write = { method: 'POST', headers: { 'X-Eval': 'studio' }, body: JSON.stringify({ name: '本机测试' }) }
    assert.equal((await fetch(host.base + '/api/projects', write)).status, 403)
    assert.deepEqual(await (await host.request('/api/projects')).json(), [])
    id = (await (await host.request('/api/projects', write)).json()).id
    assert.ok(id)
  } finally {
    await host.close()
  }
  const next = await startDesktop(home)
  try {
    assert.equal((await next.request('/api/projects')).status, 200)
    const projects = await (await next.request('/api/projects')).json()
    assert.deepEqual(projects.map(p => p.id), [id])
    assert.equal((await fetch(next.base, { headers: { cookie: host.cookie } })).status, 403)
  } finally {
    await next.close()
  }
})
