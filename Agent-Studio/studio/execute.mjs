import { forRun } from './criteria.mjs'
import { spawn } from 'node:child_process'
import { join } from 'node:path'
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs'
import { root, hash, requireThat } from './catalog.mjs'
const cwd = root
export function snapshot() {
  const files = {}
  for (const name of readdirSync(import.meta.dirname).sort()) {
    if (!/\.(js|mjs|html|css)$/.test(name)) continue
    files[name] = hash(readFileSync(join(import.meta.dirname, name), 'utf8'))
  }
  return { files, version: hash(files) }
}
export function config(job) {
  return {
    description: 'Agent 评测 · ' + job.id,
    sharing: false,
    prompts: ['{{case_id}}'],
    providers: [
      { id: 'file://' + join(import.meta.dirname, 'provider.mjs'), label: 'Agent · 对话与业务验收' }
    ],
    tests: job.cases.map((c) => {
      let n = 0
      // Only server-generated ids and fixed expressions enter the executable configuration.
      return {
        description: c.id,
        vars: { case_id: c.id },
        ...(forRun(c).checks.some((r) => r.layer === 'diagnostic')
          ? { assertScoringFunction: 'file://' + join(import.meta.dirname, 'aggregate.mjs') }
          : {}),
        assert: forRun(c).checks.map((rule) => {
          const model = rule.type === 'semantic'
          const code = rule.code
          return {
            type: 'javascript',
            metric: c.id + ' ' + code,
            ...(model || rule.layer === 'diagnostic'
              ? { config: { ruleCode: code, layer: rule.layer || 'required' } }
              : {}),
            value: model
              ? 'file://' + join(import.meta.dirname, 'grade.mjs')
              : 'context.providerResponse.metadata.checks[' + n++ + ']'
          }
        })
      }
    })
  }
}
export const writeJson = (p, o) => writeFileSync(p, JSON.stringify(o), { mode: 0o600 })
export async function launch(job, path, onBatch, signal, storage, connection) {
  requireThat(storage && connection, '缺少本项目的执行目录或连接')
  mkdirSync(path, { recursive: true, mode: 0o700 })
  const input = join(path, 'suite.json'),
    manifest = join(path, 'manifest.json'),
    output = join(path, 'results.json')
  requireThat(!existsSync(output), '该批次已运行')
  writeJson(manifest, job)
  writeJson(input, config(job))
  const args = [
    'eval',
    '--config',
    input,
    '--no-cache',
    '--no-share',
    '--no-progress-bar',
    '--max-concurrency',
    '1',
    '--repeat',
    String(job.k),
    '--output',
    output
  ]
  let tail = '',
    id = ''
  // Finder may not have node on PATH. Always use the same runtime as the server.
  const cli = join(cwd, 'node_modules/promptfoo/dist/src/entrypoint.js')
  const child = spawn(process.execPath, [cli, ...args], {
    cwd,
    env: {
      ...process.env,
      STUDIO_MANIFEST: manifest,
      PROMPTFOO_CONFIG_DIR: storage,
      PROMPTFOO_DISABLE_SHARING: '1',
      PROMPTFOO_DISABLE_TELEMETRY: '1',
      PROMPTFOO_DISABLE_UPDATE: '1',
      PROMPTFOO_DISABLE_VERSION_CHECK: '1',
      PROMPTFOO_EVAL_TIMEOUT_MS: '720000',
      DO_NOT_TRACK: '1',
      NO_COLOR: '1'
    },
    stdio: ['ignore', 'pipe', 'pipe', connection ? 'pipe' : 'ignore']
  })
  // One private pipe per batch. Never put the target token in arguments, a file, or the prompt.
  if (connection) {
    child.stdio[3].on('error', () => {})
    child.stdio[3].end(JSON.stringify(connection))
  }
  const parse = (buf) => {
    tail = (tail + buf).slice(-2400)
    const found = tail.match(/Starting evaluation (eval-[\w-]+T\d\d:\d\d:\d\d)/)
    if (found && !id) {
      id = found[1]
      onBatch(id, child.pid)
    }
  }
  child.stdout.on('data', parse)
  child.stderr.on('data', parse)
  const stop = () => {
    child.kill('SIGTERM')
  }
  signal?.addEventListener('abort', stop, { once: true })
  try {
    const code = await new Promise((ok, no) => {
      child.once('error', no)
      child.once('close', ok)
    })
    if (!existsSync(output)) {
      if (signal?.aborted) throw Error('已停止运行')
      const hint = tail
        .replace(/\x1b\[[0-9;]*m/g, '')
        .split('\n')
        .find((x) => /error|failed|cannot|invalid/i.test(x))
      throw Error(
        'Promptfoo 没有产出完整结果（退出码 ' +
          code +
          '） ' +
          (hint || '请检查模型配置及测试环境').slice(0, 145).replace(/[a-zA-Z0-9_-]{28,}/g, '[隐藏]')
      )
    }
    return JSON.parse(readFileSync(output, 'utf8'))
  } finally {
    signal?.removeEventListener('abort', stop)
  }
}
