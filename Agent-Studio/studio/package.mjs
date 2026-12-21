import { readFileSync, writeFileSync, mkdirSync, lstatSync } from 'node:fs'
import { join } from 'node:path'
import { zipSync } from 'fflate'
import { root } from './catalog.mjs'

// Explicit list. Never walk a user's working directory when making a copy.
const source = [
  'agents.mjs',
  'aggregate.mjs',
  'app.js',
  'assessment.js',
  'catalog.mjs',
  'check.mjs',
  'criteria.mjs',
  'design.mjs',
  'documents.mjs',
  'evidence.mjs',
  'execute.mjs',
  'export.mjs',
  'features-browser.mjs',
  'features.css',
  'features.test.mjs',
  'flow-view.js',
  'grade.mjs',
  'index.html',
  'keychain.mjs',
  'keychain.test.mjs',
  'log.mjs',
  'model.mjs',
  'native-domexception/index.cjs',
  'native-domexception/package.json',
  'package.mjs',
  'panels.js',
  'policy.mjs',
  'policy.test.mjs',
  'reliability.test.mjs',
  'trace.mjs',
  'process.mjs',
  'project.mjs',
  'projects-browser.mjs',
  'projects.js',
  'protocols.mjs',
  'provider.mjs',
  'release.js',
  'server.mjs',
  'stats.mjs',
  'style.css',
  'widgets.js'
]
const files = {}
for (const name of [
  '.gitignore',
  'README.md',
  '启动评测台.command',
  'package.json',
  'package-lock.json',
  ...source.map((s) => 'studio/' + s)
]) {
  const path = join(root, name)
  if (!lstatSync(path).isFile()) throw Error('不接受链接文件 ' + name)
  const bytes = readFileSync(path)
  if (
    /\/Users\/|sk-[a-zA-Z0-9_-]{20,}|app-[A-Za-z0-9]{20,}|BEGIN (?:RSA |EC )?PRIVATE KEY/.test(
      bytes.toString()
    )
  )
    throw Error('请先检查 ' + name)
  files['Agent-Studio/' + name] = [
    bytes,
    { os: 3, attrs: (name.endsWith('.command') ? 0o100755 : 0o100644) << 16, mtime: new Date(2026, 0, 1) }
  ]
}
mkdirSync(join(root, 'dist'), { recursive: true })
writeFileSync(join(root, 'dist', 'Agent-Studio.zip'), zipSync(files, { level: 8 }))
console.log('已生成 dist/Agent-Studio.zip，共 ' + Object.keys(files).length + ' 个文件')
