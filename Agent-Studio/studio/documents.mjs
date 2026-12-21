import { hash, clean, uid, requireThat, validate } from './catalog.mjs'
import { design } from './design.mjs'
const groups = (d) => [d.nodes, ...d.flows.map((f) => f.nodes)]
const identity = (c) => hash([c.question, c.expected, c.role, c.task])
// Compare PRD requirements before reviewer edits, ignoring line numbers and layout.
function outline(d) {
  const entries = {}
  function add(n, adjacent = []) {
    const key = JSON.stringify([n.task, n.key || n.title])
    const questions = n.links.map((i) => identity(d.items[i])).sort()
    entries[key] = { title: n.task + ' / ' + n.title, hash: hash([n.title, questions, adjacent.sort()]) }
  }
  for (const n of d.nodes) add(n)
  for (const f of d.flows)
    f.nodes.forEach((n, i) =>
      add(
        n,
        f.edges.flatMap((e) =>
          e.from === i
            ? ['to ' + f.nodes[e.to].key + ' ' + e.label]
            : e.to === i
              ? ['from ' + f.nodes[e.from].key + ' ' + e.label]
              : []
        )
      )
    )
  return entries
}
function difference(from, to) {
  const keys = new Set([...Object.keys(from), ...Object.keys(to)])
  return [...keys].flatMap((k) =>
    !from[k]
      ? ['新增 ' + to[k].title]
      : !to[k]
        ? ['移除 ' + from[k].title]
        : from[k].hash !== to[k].hash
          ? ['变更 ' + to[k].title]
          : []
  )
}
export function documents({ state, pick, batchSave, save, modelFor }) {
  const saved = (state.documents ??= {})
  const drafts = new Map()
  const list = () =>
    Object.values(saved)
      .sort((a, b) => b.updated.localeCompare(a.updated))
      .map((d) => ({
        name: d.name,
        revision: d.revision,
        updated: d.updated,
        version: d.version,
        designer: d.designer,
        count: d.selected.length
      }))
  function stage(data) {
    const id = uid('doc')
    for (const [i, item] of data.items.entries()) {
      if (item.existing) {
        const c = pick(item.existing)
        data.items[i] = { ...c, existing: c.id }
      }
    }
    if (drafts.size >= 32) drafts.delete(drafts.keys().next().value)
    drafts.set(id, structuredClone(data))
    return { ...data, draft: id }
  }
  function load(revision) {
    requireThat(Object.hasOwn(saved, revision), '当前项目没有这份流程')
    return stage(structuredClone(saved[revision]))
  }
  async function generate(body) {
    const text = clean(body.text, 140000),
      name = clean(body.name, 58) || '需求文档'
    const revision = hash([name, text])
    if (saved[revision] && !body.redesign && !body.ai) return load(revision)
    const model = body.ai ? modelFor(body) : undefined
    const data = await design(body, state.profile, model)
    const prev = saved[revision] || saved[list().find((x) => x.name === name)?.revision]
    const index = outline(data)
    const changes = prev ? difference(prev.index || outline(prev), index) : null
    const sourceCount = data.items.length
    let retained = 0
    if (prev) {
      // Carry over only human decisions for the same node and an unchanged input/expectation pair.
      const before = groups(prev)
      const matches = new Map(prev.items.map((c, i) => [identity(c), i]))
      const manual = new Set(
        before
          .flat()
          .filter((n) => n.managed)
          .flatMap((n) => n.links)
      )
      // Retain supplementary library cases, but never resurrect removed PRD requirements.
      for (const j of manual) {
        const c = prev.items[j]
        if (
          j >= prev.sourceCount &&
          c.existing &&
          !data.items.some((x) => identity(x) === identity(c)) &&
          data.items.length < 120
        )
          data.items.push({ ...c })
      }
      for (const c of data.items) {
        const old = prev.items[matches.get(identity(c))]
        if (old?.existing && identity(pick(old.existing)) === identity(c)) c.existing = old.existing
      }
      for (const [k, nodes] of groups(data).entries()) {
        const oldGroup = k ? prev.flows.find((f) => f.name === data.flows[k - 1].name)?.nodes : before[0]
        for (const n of nodes) {
          const old = oldGroup?.find((x) => x.key === n.key && x.task === n.task && x.title === n.title)
          if (!old?.managed) continue
          for (const [i, c] of data.items.entries()) {
            const oldIndex = matches.get(identity(c))
            if (oldIndex == null) continue
            const shouldLink = old.links.includes(oldIndex)
            n.links = n.links.filter((v) => v !== i)
            if (shouldLink) {
              n.links.push(i)
              ;(n.linkReasons ??= {})[i] = '沿用已保存关联'
              retained++
            }
            n.managed = true
          }
        }
      }
    }
    if (prev) {
      data.selected = data.items.flatMap((c, i) => {
        const oldIndex = prev.items.findIndex((p) => identity(p) === identity(c))
        return oldIndex < 0 || prev.selected.includes(oldIndex) ? [i] : []
      })
    }
    return stage({
      ...data,
      text,
      name,
      revision,
      index,
      changes,
      sourceCount,
      version: saved[revision]?.version || 0,
      retained
    })
  }
  function commit(body) {
    const base = drafts.get(body.draft)
    requireThat(base, '这份方案来自其他项目或已过期，请重新打开')
    requireThat(base.version === (saved[base.revision]?.version || 0), '其他窗口已保存新版本，请重新打开')
    const d = structuredClone(base)
    requireThat(
      Array.isArray(body.items) && Array.isArray(body.selected) && body.items.length >= base.items.length,
      '缺少设计用例'
    )
    const selected = [...new Set(body.selected)]
    const validIndex = (i) => Number.isInteger(i) && i >= 0 && i < body.items.length
    requireThat(body.items.length <= 120 && selected.every(validIndex), '用例数量或选择范围错误')
    const maps = groups(d)
    requireThat(body.links?.length === maps.length, '流程版本不一致')
    for (const [k, nodes] of maps.entries()) {
      requireThat(body.links[k]?.length === nodes.length, '节点数量不一致')
      for (const [j, n] of nodes.entries()) {
        const links = body.links[k][j]
        requireThat(Array.isArray(links) && links.every(validIndex), '节点引用无效')
        if (JSON.stringify(n.links) !== JSON.stringify(links)) n.managed = true
        for (const i of links) if (!n.links.includes(i)) (n.linkReasons ??= {})[i] = '手动关联'
        n.links = [...new Set(links)]
      }
    }
    const items = body.items.map((c) => {
      if (c.existing) {
        const current = pick(c.existing)
        requireThat(current.version === c.version, '用例已变更，请重新打开流程')
        return { ...current, existing: current.id }
      }
      const item = validate({ ...c, revision: d.revision })
      if (c.warning) item.warning = clean(c.warning, 500)
      delete item.id
      return item
    })
    const fresh = selected.filter((i) => !items[i].existing)
    const result = fresh.length ? batchSave({ items: fresh.map((i) => items[i]) }, true) : []
    fresh.forEach((i, j) => {
      items[i].existing = result[j].id
    })
    Object.assign(d, {
      items,
      selected,
      updated: new Date().toISOString(),
      version:
        1 +
        Math.max(
          0,
          ...Object.values(saved)
            .filter((x) => x.name === d.name)
            .map((x) => x.version)
        )
    })
    saved[d.revision] = d
    save()
    drafts.delete(body.draft)
    return {
      ids: [...new Set(selected.map((i) => items[i].existing))],
      revision: d.revision,
      version: d.version
    }
  }
  return { list, load, generate, commit }
}
