import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { startDesktop } from '../Agent-Studio/studio/desktop-fixture.mjs'

const root = resolve(import.meta.dirname,'..')
const zip = join(root,'同事接入','GAUGE-macOS-Apple-Silicon.zip')
mkdirSync(join(root,'.tmp'),{recursive:true})
const dir = mkdtempSync(join(root,'.tmp','GAUGE 安装测试-'))
const bundle = join(dir,'GAUGE.app')
const studio = join(root,'Agent-Studio')
const app = join(bundle,'Contents/Resources/app')
const node = join(bundle,'Contents/Helpers/node')
const env = {
  HOME:process.env.HOME, TMPDIR:process.env.TMPDIR, LANG:'zh_CN.UTF-8',
  PATH:'/usr/bin:/bin:/usr/sbin:/sbin', NODE_ENV:'production',
  STUDIO_HOME:join(dir,'临时项目'), STUDIO_TEST_APP:app
}
const run = (program,args,cwd=dir) => execFileSync(program,args,{cwd,env,stdio:'inherit'})
try {
  run('/usr/bin/ditto',['-x','-k',zip,dir])
  assert.deepEqual(readdirSync(dir),['GAUGE.app'])
  const verify = () => run('/usr/bin/codesign',['--verify','--deep','--strict',bundle])
  verify()
  const files = readdirSync(bundle, {recursive:true,withFileTypes:true})
  assert.ok(!files.some(f=> f.isSymbolicLink() || f.name.endsWith('.command') || /^(?:\.env(?:\..*)?|projects\.json|agents\.json|state\.json|.*\.db(?:-.+)?)$/.test(f.name)))
  run(node,['--input-type=module','-e',`
    import { zipSync, strToU8 } from 'fflate'
    import { unpack } from './studio/design.mjs'
    import { macKeychain } from './studio/keychain.mjs'
    import assert from 'node:assert/strict'
    assert.ok(macKeychain(), '无法加载钥匙串组件')
    const word = zipSync({'word/document.xml':strToU8('<w:p><w:t>GAUGE 文档</w:t></w:p>')})
    assert.equal(unpack(Buffer.from(word).toString('base64')).trim(),'GAUGE 文档')
  `],app)
  const host = await startDesktop(env.STUDIO_HOME, app, node, env)
  try {
    assert.equal((await fetch(host.base)).status, 403)
    assert.equal((await fetch(host.base + '/api/projects')).status, 403)
    assert.deepEqual(await (await host.request('/api/projects')).json(), [])
    assert.match(await (await host.request('/')).text(), /<title>GAUGE<\/title>/)
  } finally {
    await host.close()
  }
  console.log('✓ ZIP 解压、签名、空白项目、Word 解析、桌面会话隔离和退出回收验证通过')
  for (const file of ['features-browser.mjs','projects-browser.mjs']) {
    run(node,[join(studio,'studio',file)],studio)
  }
  verify()
  console.log('✓ 两组端到端测试均使用 ZIP 内的 Node、服务及评测引擎，应用签名仍然有效')
} finally {
  rmSync(dir,{recursive:true,force:true})
}
