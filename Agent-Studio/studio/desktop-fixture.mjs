// Exercise the same private transport as GAUGE.app, including startup and graceful exit.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createInterface } from 'node:readline'
import { join } from 'node:path'
import { root } from './catalog.mjs'

export async function startDesktop(home, runtime = process.env.STUDIO_TEST_APP || root,
  node = process.execPath, env = process.env) {
  const child = spawn(node, [join(runtime, 'studio/server.mjs'), '--desktop'], {
    cwd: runtime, stdio: ['pipe', 'pipe', 'inherit'], env: { ...env, STUDIO_HOME: home }
  })
  const exited = once(child, 'exit')
  const close = async () => {
    child.stdin.end()
    const timeout = setTimeout(() => child.kill(), 10000)
    try {
      const [code] = await exited
      assert.equal(code, 0, '内置服务未正常退出')
    } finally {
      clearTimeout(timeout)
    }
  }
  const startup = setTimeout(() => child.kill(), 20000)
  try {
    const lines = createInterface({ input: child.stdout })
    const [line] = await Promise.race([once(lines, 'line'), exited])
    const match = /^GAUGE_READY (\d+) ([a-f0-9-]{36})$/.exec(line)
    assert.ok(match, '桌面服务没有就绪')
    const base = 'http://127.0.0.1:' + match[1]
    const headers = { 'X-Gauge-Session': match[2] }
    const response = await fetch(base, { headers })
    assert.equal(response.status, 200)
    assert.match(await response.text(), /<title>GAUGE<\/title>/)
    const cookie = response.headers.get('set-cookie')?.split(';')[0]
    assert.ok(cookie?.startsWith('gauge_session='))
    return {
      base, close, cookie,
      async authorize(page) {
        const result = await page.request.get(base, { headers })
        assert.equal(result.status(), 200)
        await result.dispose()
      },
      request(path, opts = {}) {
        const url = new URL(path, base)
        assert.equal(url.origin, base)
        return fetch(url, { ...opts, headers: { ...opts.headers, cookie }, redirect: 'error' })
      }
    }
  } catch (err) {
    child.kill()
    throw err
  } finally {
    clearTimeout(startup)
  }
}
