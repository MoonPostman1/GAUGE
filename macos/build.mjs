// Build the macOS bundle directly from audited runtime files and isolated test traces.
// No project data, user configuration or local .env files are part of the .app.
import {
  chmodSync, constants, copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync,
  readdirSync, renameSync, rmSync, writeFileSync
} from 'node:fs'
import { join, resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'

const src = import.meta.dirname
const root = resolve(src, '..')
const studio = join(root, 'Agent-Studio')
const distribution = join(root, '同事接入')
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

// Keep this allowlist independent of checkout contents, test fixtures and project data.
const runtimeFiles = [
  'agents.mjs',
  'aggregate.mjs',
  'app.js',
  'assessment.js',
  'catalog.mjs',
  'criteria.mjs',
  'design.mjs',
  'documents.mjs',
  'evidence.mjs',
  'execute.mjs',
  'export.mjs',
  'features.css',
  'flow-view.js',
  'grade.mjs',
  'index.html',
  'keychain.mjs',
  'log.mjs',
  'model.mjs',
  'panels.js',
  'policy.mjs',
  'trace.mjs',
  'process.mjs',
  'project.mjs',
  'projects.js',
  'protocols.mjs',
  'provider.mjs',
  'release.js',
  'server.mjs',
  'stats.mjs',
  'style.css',
  'widgets.js',
]

function sources(icon) {
  const extract = (name) => {
    const path = join(studio, name)
    assert.ok(lstatSync(path).isFile(), '构建只接受普通文件 ' + name)
    const source = read(path)
    assert.ok(!/\/Users\/|sk-[a-zA-Z0-9_-]{20,}|app-[A-Za-z0-9]{20,}|BEGIN (?:RSA |EC )?PRIVATE KEY/.test(source),
      '请先检查 ' + name)
    return source
  }
  assert.ok(lstatSync(join(studio, 'studio')).isDirectory())
  const lock = JSON.parse(extract('package-lock.json'))
  const { name, type, license, dependencies } = JSON.parse(extract('package.json'))
  writeFileSync(join(app, 'package.json'), JSON.stringify({ name, type, license, private:true, dependencies }))
  ensure(join(app,'studio'))
  for (const filename of runtimeFiles) {
    let body = extract('studio/' + filename)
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
    else if (entry.isFile() && !/\.(?:map|ts|mts|cts|tsx|log|pyc|env|p12|key|sqlite|db|command)$/i.test(file)) copy(from,dest)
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
  copy(join(root,'LICENSE'),join(resources,'GAUGE-LICENSE.txt'))
  copy(join(root,'THIRD_PARTY_NOTICES.md'),join(resources,'THIRD_PARTY_NOTICES.md'))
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
  ensure(distribution)
  renameSync(zip, join(distribution, archive))
  console.log('已生成 同事接入/' + archive + '，解压后仅有 ' + name)
} finally {
  rmSync(work,{recursive:true,force:true})
}
