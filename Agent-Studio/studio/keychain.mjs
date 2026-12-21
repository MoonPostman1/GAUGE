import { createHash } from 'node:crypto'
import { realpathSync } from 'node:fs'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const digest = (parts) => createHash('sha256').update(JSON.stringify(parts)).digest('hex')
const service = 'GAUGE · app.gauge.evalstudio'

// Load the native binding only in the local service, never in the evaluation worker.
export function macKeychain() {
  if (process.platform !== 'darwin') return null
  try {
    const { Entry } = require('@napi-rs/keyring')
    const entry = (account) => new Entry(service, account)
    return {
      get: (account) => entry(account).getPassword(),
      set: (account, data) => entry(account).setPassword(data),
      delete: (account) => entry(account).deletePassword()
    }
  } catch {
    return null
  }
}

// One item per project and connection, so rotating two keys takes one write.
// Neither an account name nor a copied agents.json identifies a reusable secret.
export function keyStore(home, vault) {
  const project = realpathSync(home)
  const account = (id) => digest([project, id])
  const binding = (a) => digest([a.id, a.type, a.url, a.auth, a.lookupURL, a.lookupAuth])
  const valid = (value, required) =>
    required ? typeof value === 'string' && /^[\x21-\x7e]{1,4096}$/.test(value) : value === ''

  function read(a) {
    if (!vault) return { problem: 'unavailable' }
    try {
      const data = vault.get(account(a.id))
      if (data == null) return { problem: 'missing' }
      const { target, token, readKey } = JSON.parse(data)
      if (target !== binding(a) || !valid(token, a.auth !== 'none') || !valid(readKey, a.lookupAuth === 'bearer'))
        return { problem: 'mismatch' }
      return { token, readKey }
    } catch {
      return { problem: 'locked' }
    }
  }

  function update(previous, next, keys, commit) {
    if (!previous?.remember && !next?.remember) return commit()
    if (!vault) throw Error('本机钥匙串不可用，无法更改已保存的密钥。请在原 Mac 上检查钥匙串')
    const id = account((next || previous).id)
    const value = next?.remember ? JSON.stringify({ target: binding(next), ...keys }) : null
    const write = (data) => {
      if (data != null) vault.set(id, data)
      else if (!vault.delete(id) && vault.get(id) != null) throw Error('删除未完成')
    }
    let old
    try {
      old = vault.get(id)
      if (old !== value) write(value)
    } catch {
      throw Error('无法更新本机钥匙串，请解锁并允许访问后重试。连接尚未更改')
    }
    try {
      commit()
    } catch {
      try {
        if (old !== value) write(old)
      } catch {
        throw Error('连接保存失败，钥匙串未能恢复。请解锁钥匙串并重新保存密钥')
      }
      throw Error('无法写入连接配置，请检查项目目录权限和磁盘空间')
    }
  }
  return { read, update }
}
