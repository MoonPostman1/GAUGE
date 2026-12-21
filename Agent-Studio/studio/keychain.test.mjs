import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { registry } from './agents.mjs'
import { root } from './catalog.mjs'

function setup(t) {
  const tmp = join(root, '.tmp')
  mkdirSync(tmp, { recursive: true })
  const home = mkdtempSync(join(tmp, 'key-test-'))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  const data = {
    name: '隔离连接', type: 'http', auth: 'apiKey', url: 'https://example.test/chat',
    lookupURL: 'https://example.test/read', lookupAuth: 'bearer',
    token: randomUUID(), lookupToken: randomUUID(), remember: true
  }
  return { home, data, file: join(home, 'agents.json'), vault: new Map() }
}

test('主密钥和回查密钥跨重启恢复，留空保留、单独轮换、关闭记忆和移除', (t) => {
  const { home, data, file, vault } = setup(t)
  const { id } = registry(home, vault).save(data)
  const reopened = registry(home, vault)
  assert.equal(vault.size, 1)
  const link = reopened.resolve(id, 1)
  assert.ok(link.token === data.token && link.readKey === data.lookupToken)
  const publicData = readFileSync(file, 'utf8') + JSON.stringify(reopened.all())
  for (const value of [data.token, data.lookupToken, ...vault.keys()]) assert.ok(!publicData.includes(value))
  const edit = { ...data, id, revision: 1, token: '', lookupToken: '', name: '改名' }
  reopened.save(edit)
  const fresh = randomUUID()
  reopened.save({ ...edit, revision: 2, lookupToken: fresh })
  assert.equal(vault.size, 1)
  const restored = registry(home, vault)
  const current = restored.resolve(id, 3)
  assert.ok(current.token === data.token && current.readKey === fresh)
  assert.ok(!readFileSync(file, 'utf8').includes(fresh))
  restored.save({ ...edit, revision: 3, remember: false })
  assert.equal(vault.size, 0)
  assert.ok(restored.resolve(id, 4).readKey === fresh)
  assert.equal(registry(home, vault).all()[0].ready, false)
  restored.save({ ...edit, revision: 4, remember: true })
  assert.equal(vault.size, 1)
  registry(home, vault).remove(id)
  assert.equal(vault.size, 0)
  assert.deepEqual(registry(home, vault).all(), [])
})

test('按项目与连接隔离，阻止配置篡改、跨地址复用及鉴权切换', (t) => {
  const { home, data, file, vault } = setup(t)
  const db = registry(home, vault)
  const { id } = db.save(data)
  const other = db.save({ ...data, name: '另一连接', token: randomUUID() })
  assert.equal(vault.size, 2)
  assert.ok(registry(home, vault).resolve(other.id).token !== data.token)
  const config = JSON.parse(readFileSync(file, 'utf8'))
  const copy = setup(t)
  writeFileSync(copy.file, JSON.stringify(config))
  assert.equal(registry(copy.home, vault).all()[0].ready, false)
  const edit = { ...data, id, revision: 1, token: '', lookupToken: '' }
  for (const change of [{ url: data.url + '2' }, { auth: 'bearer' }, { lookupURL: data.lookupURL + '2' }]) {
    assert.throws(() => db.save({ ...edit, ...change }), /密钥/)
    writeFileSync(file, JSON.stringify([{ ...config[0], ...change }]))
    const altered = registry(home, vault)
    assert.equal(altered.all()[0].keyProblem, 'mismatch')
    assert.throws(() => altered.resolve(id), /密钥/)
  }
  db.save({ ...edit, auth: 'none' })
  const onlyRead = registry(home, vault).resolve(id)
  assert.ok(!onlyRead.token && onlyRead.readKey === data.lookupToken)
  db.save({ ...edit, revision: 2, auth: 'none', lookupAuth: 'none' })
  assert.equal(vault.size, 1)
  assert.ok(registry(home, vault).all().every((a) => a.ready))
})

test('钥匙串锁定时可以重试，缺失、拒绝访问和存储失败不回显错误原文', (t) => {
  const { home, data, file, vault } = setup(t)
  const { id } = registry(home, vault).save(data)
  const before = readFileSync(file, 'utf8')
  const fail = () => { throw Error(data.token) }
  const blocked = { get: fail, set: fail, delete: fail }
  const locked = registry(home, blocked)
  assert.equal(locked.all()[0].keyProblem, 'locked')
  assert.throws(() => locked.resolve(id), /密钥/)
  blocked.get = vault.get.bind(vault)
  assert.deepEqual(locked.retry(id), { ok: true })
  assert.ok(locked.resolve(id).token === data.token)
  const safe = (err) => err.message.includes('钥匙串') && !err.message.includes(data.token)
  assert.throws(() => locked.remove(id), safe)
  assert.throws(() => locked.save({ ...data, id, revision: 1, token: randomUUID() }), safe)
  assert.equal(readFileSync(file, 'utf8'), before)
  assert.equal(registry(home, null).all()[0].keyProblem, 'unavailable')
  vault.clear()
  assert.equal(registry(home, vault).all()[0].keyProblem, 'missing')
  assert.throws(() => registry(home, null).save({ ...data, id, revision: 1 }), safe)
  assert.equal(readFileSync(file, 'utf8'), before)
})

test('配置写入失败时撤销密钥轮换和删除，保留旧连接', (t) => {
  const { home, data, file, vault } = setup(t)
  const db = registry(home, vault)
  const { id } = db.save(data)
  mkdirSync(file + '.next')
  assert.throws(() => db.save({ ...data, id, revision: 1, token: randomUUID() }), /配置/)
  assert.throws(() => db.remove(id), /配置/)
  assert.ok(registry(home, vault).resolve(id, 1).token === data.token)
})

test('旧版配置需首次填写，OpenAI 兼容、Dify 对话和工作流均可恢复', (t) => {
  const { home, data, file, vault } = setup(t)
  const legacy = { id: 'agent-' + randomUUID(), revision: 1, type: 'openai', url: 'https://example.test/v1/chat/completions',
    model: 'test', name: '裁判', auth: 'bearer' }
  writeFileSync(file, JSON.stringify([legacy]))
  const db = registry(home, vault)
  assert.equal(db.all()[0].ready, false)
  db.save({ ...legacy, token: data.token, remember: true })
  for (const type of ['dify', 'workflow']) db.save({ type, name: type, url: data.url, token: randomUUID(), remember: true })
  assert.equal(vault.size, 3)
  assert.ok(registry(home, vault).all().every((a) => a.ready && a.remember))
})
