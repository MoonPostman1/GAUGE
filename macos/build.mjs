// Build from the source distribution and a clean, isolated run of the product tests.
// No project data, user configuration or local .env files are part of the .app.
import {
  chmodSync, constants, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync,
  readdirSync, renameSync, rmSync, writeFileSync
} from 'node:fs'
import { join, resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'

const src = import.meta.dirname
const root = resolve(src, '..')
const studio = join(root, 'Agent-Studio')
const distribution = join(root, '同事接入')
const { unzipSync } = createRequire(join(studio, 'package.json'))('fflate')
const run = (cmd, args, options) => execFileSync(cmd, args, { cwd: root, stdio: 'inherit', ...options })
const read = (file) => readFileSync(file, 'utf8')
const copy = (from, to) => copyFileSync(from, to, constants.COPYFILE_FICLONE)
const ensure = (dir) => { mkdirSync(dir, {recursive:true}); return dir }
const name = 'GAUGE.app'
const archive = 'GAUGE-macOS-Apple-Silicon.zip'
assert.equal(process.platform, 'darwin')
assert.equal(process.arch, 'arm64')
const license = join(src, 'LICENSE-node-' + process.version + '.txt')
assert.ok(existsSync(license), '请提供与构建使用的 Node.js 版本一致的许可证 ' + license)
const previous = join(root, name)
if (existsSync(previous)) {
  const id = execFileSync('/usr/libexec/PlistBuddy', ['-c', 'Print :CFBundleIdentifier', join(previous, 'Contents/Info.plist')], {encoding:'utf8'}).trim()
  assert.equal(id, 'app.gauge.evalstudio', '同名文件与 GAUGE 无关，已中止构建')
  const probe = execFileSync('/bin/ps', ['-axo', 'command='], { encoding: 'utf8', maxBuffer: 16e6 })
  assert.ok(!probe.split('\n').some(c => c.startsWith(previous + '/Contents/')), '请先退出正在运行的 GAUGE')
}

const work = mkdtempSync(join(ensure(join(root, '.tmp')), 'mac-build-'))
const bundle = join(work, name)
const contents = join(bundle, 'Contents')
const resources = ensure(join(contents, 'Resources'))
const app = ensure(join(resources, 'app'))
const bin = ensure(join(contents, 'MacOS'))
const node = join(ensure(join(contents, 'Helpers')), 'node')

function icons() {
  const iconset = ensure(join(work,'GAUGE.iconset'))
  for (const size of [16,32,128,256,512]) {
    for (const scale of [1,2]) {
      const pixels = String(size*scale)
      const file = join(iconset, 'icon_' + size + 'x' + size + (scale === 2 ? '@2x' : '') + '.png')
      run('/usr/bin/sips',['-z',pixels,pixels,join(src,'GAUGE.png'),'--out',file],{stdio:'ignore'})
    }
  }
  run('/usr/bin/iconutil',['-c','icns','-o',join(resources,'GAUGE.icns'),iconset])
  return 'data:image/png;base64,' + readFileSync(join(iconset,'icon_128x128.png')).toString('base64')
}

function sources(icon) {
  const snapshot = unzipSync(readFileSync(join(distribution, 'Agent-Studio.zip')))
  const extract = (name) => Buffer.from(snapshot['Agent-Studio/' + name]).toString('utf8')
  const lock = JSON.parse(extract('package-lock.json'))
  const { name, type, dependencies } = JSON.parse(extract('package.json'))
  writeFileSync(join(app, 'package.json'), JSON.stringify({ name, type, private:true, dependencies }))
  ensure(join(app,'studio'))
  for (const path of Object.keys(snapshot)) {
    if (!/^Agent-Studio\/studio\/[\w.-]+\.(?:m?js|html|css)$/.test(path)) continue
    const filename = path.split('/').at(-1)
    if (/^(?:check|package)\.mjs$|(?:-browser|\.test)\.mjs$/.test(filename)) continue
    let body = extract('studio/' + filename)
    if (['index.html','projects.js','app.js'].includes(filename)) body = body.replaceAll('Agent 评测台', 'GAUGE')
    if (filename === 'index.html') body = body.replace(/href="data:image\/svg\+xml,[^"]+"/, 'href="' + icon + '"')
    if (filename === 'projects.js') {
      body = body.replace(/^export const mark = .*$/m,
        'export const mark = `<img width="46" height="46" alt="" src="${document.querySelector("link[rel=icon]").href}">`')
      assert.ok(body.includes('link[rel=icon]'), '请检查项目页图标')
    }
    writeFileSync(join(app,'studio',filename),body)
  }
  return lock
}

// Include complete runtime packages (including lazy modules, migrations, data and licences).
// Omit development files and optional providers never used by this fixed Promptfoo suite.
function copyPackage(dir, target) {
  ensure(target)
  for (const entry of readdirSync(dir,{withFileTypes:true})) {
    const file = entry.name
    if (file.startsWith('.') || /^(test|tests|__tests__|examples|coverage|docs)$/i.test(file)) continue
    const from = join(dir,file), dest = join(target,file)
    if (entry.isDirectory()) copyPackage(from,dest)
    else if (entry.isFile() && !/\.(?:map|ts|mts|cts|tsx|log|pyc|env|p12|key|sqlite|db)$/i.test(file)) copy(from,dest)
  }
}

function dependencies(lock) {
  const trace = join(work,'modules')
  const env = { ...process.env, GAUGE_BUILD_TRACE:trace, NODE_OPTIONS:'--require="' + join(src,'trace.cjs') + '"' }
  delete env.STUDIO_TEST_APP
  run('npm',['test'],{env})
  const modules = new Set(read(trace).trim().split('\n'))
  // DOCX import and esbuild's platform executable are resolved on demand.
  modules.add('fflate')
  modules.add('@esbuild/darwin-arm64')
  modules.add('@napi-rs/keyring')
  modules.add('@napi-rs/keyring-darwin-arm64')
  for (const required of ['elkjs','promptfoo','@libsql/darwin-arm64']) assert.ok(modules.has(required), required)
  for (const pkg of modules) {
    assert.match(pkg,/^(?:@[\w.-]+\/)?[\w.-]+$/)
    const path = 'node_modules/' + pkg
    const expected = lock.packages[path]
    assert.ok(expected, '缺少锁定版本 ' + path)
    const installed = JSON.parse(read(join(studio, path,'package.json')))
    assert.equal(installed.version, expected.version, '依赖版本不匹配 ' + pkg)
    copyPackage(join(studio,path),join(app,path))
  }
  console.log('已收录 ' + modules.size + ' 个运行依赖包')
}

function runtime() {
  run('/usr/bin/clang', ['-arch','arm64','-fobjc-arc','-fblocks','-fno-modules','-Os',
    '-mmacosx-version-min=14.0','-framework','Cocoa','-framework','WebKit',
    join(src,'GAUGE.m'),'-o',join(bin,'GAUGE')])
  copy(join(src,'Info.plist'),join(contents,'Info.plist'))
  copy(license,join(resources,'Node-LICENSE.txt'))
  const archs = execFileSync('/usr/bin/lipo',['-archs',process.execPath],{encoding:'utf8'}).trim()
  if (archs === 'arm64') copy(process.execPath,node)
  else run('/usr/bin/lipo',[process.execPath,'-thin','arm64','-output',node])
  chmodSync(node,0o755)
  run('/usr/bin/codesign',['--verify','--strict',node])
  run('/usr/bin/codesign',['--verify','--strict', join(app,'node_modules/@libsql/darwin-arm64/index.node')])
  run('/usr/bin/codesign',['--verify','--strict',join(app,'node_modules/@napi-rs/keyring-darwin-arm64/keyring.darwin-arm64.node')])
  run('/usr/bin/codesign',['--sign','-','--timestamp=none','--force',bundle])
  run('/usr/bin/codesign',['--verify','--deep','--strict',bundle])
}

try {
  const lock = sources(icons())
  dependencies(lock)
  runtime()
  const zip = join(work,archive)
  run('/usr/bin/ditto',['-c','-k','--keepParent','--norsrc','--noextattr',bundle,zip])
  run('/usr/bin/unzip',['-tq',zip])
  const backup = join(work,'previous.app')
  if (existsSync(previous)) renameSync(previous,backup)
  try {
    renameSync(bundle,previous)
    renameSync(zip,join(distribution,archive))
  } catch (err) {
    if (existsSync(previous)) renameSync(previous,bundle)
    if (existsSync(backup)) renameSync(backup,previous)
    throw err
  }
  if (existsSync(backup)) rmSync(backup,{recursive:true})
  console.log('已生成 ' + name + ' 和 同事接入/' + archive)
} finally {
  if (!existsSync(join(work,'previous.app'))) rmSync(work,{recursive:true,force:true})
}
