import { readdirSync, readFileSync, existsSync, realpathSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'
import { execFileSync } from 'node:child_process'
import { root } from './catalog.mjs'

const local = (name) => realpathSync(name).startsWith(realpathSync(root) + sep)
const dependencies = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).dependencies
for (const pkg of Object.keys(dependencies)) {
  const path = join(root, 'node_modules', pkg, 'package.json')
  if (
    !existsSync(path) ||
    !local(path) ||
    JSON.parse(readFileSync(path, 'utf8')).version !== dependencies[pkg]
  )
    throw Error('请在程序目录执行 npm ci 安装锁定版本的 ' + pkg)
}
const dir = import.meta.dirname
for (const name of readdirSync(dir).filter((n) => /\.(?:mjs|js)$/.test(n))) {
  const path = join(dir, name)
  execFileSync(process.execPath, ['--check', path])
  const source = readFileSync(path, 'utf8')
  for (const m of source.matchAll(
    /(?:^import\s+(?:[^'";]*?\s+from\s+)?|\bimport\s*\(\s*|\brequire\s*\(\s*)['"]([^'"]+)['"]/gm
  )) {
    const ref = m[1]
    if (
      ref.startsWith('node:') ||
      Object.keys(dependencies).some((pkg) => ref === pkg || ref.startsWith(pkg + '/'))
    )
      continue
    if (!ref.startsWith('./') || !local(resolve(dir, ref))) throw Error(name + ' 引用了程序目录之外的文件')
  }
}
console.log('✓ 语法及项目内依赖检查通过')
