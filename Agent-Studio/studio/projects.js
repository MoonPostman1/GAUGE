import { esc, field, input, area, btn, value, icon } from './widgets.js'
export const projectId = new URLSearchParams(location.search).get('project') || ''
export const urlFor = (path) =>
  '/api/' +
  path +
  (path === 'projects' ? '' : (path.includes('?') ? '&' : '?') + 'project=' + encodeURIComponent(projectId))
import { logoField } from './instruments.js'
export const mark = `<svg aria-hidden="true" viewBox="0 0 42 36" fill="currentColor"><path d="M1 18A17 17 0 0 1 18 1v7A10 10 0 1 0 28 20h-8v-6h16v4a17.5 17.5 0 0 1-35 0"/><path d="M21 1h20l-6 7H21z"/></svg>`
export const profileFields = (
  p = {}
) => `<div class="pair">${field('项目名称', input('productName', p.name, '如 蓝鲸点餐', 'text', 'maxlength="48"'))}${field('测试环境', input('environment', p.environment, '测试环境', 'text', 'maxlength="60"'))}</div>
${field('产品背景与角色', area('context', p.context, 3, '谁在什么场景下使用这个 Agent？希望它帮用户完成什么？'))}
${field('关键业务与约束', area('constraints', p.constraints, 3, '如 未确认前不能下单，加入购物车后应能查到对应商品。'))}
<details class="collect" ${p.examples || p.contract ? 'open' : ''}><summary>交互样例与接口契约 · 可选</summary><div class="stack tight">
${field('典型对话与业务结果', area('examples', p.examples, 3, '用脱敏样例说明真实操作。'))}
${field('响应和回查字段', area('contract', p.contract, 3, '例如 cart.items.0.qty 是回查返回的数量。请勿粘贴密钥。'))}</div></details>
<small>项目资料供设计模型理解产品。请勿填写密钥或个人隐私。</small>`
export const profileData = () => ({
  name: value('productName'),
  environment: value('environment'),
  context: value('context'),
  constraints: value('constraints'),
  examples: value('examples'),
  contract: value('contract')
})
export function chooser(list) {
  document.body.classList.add('portal')
  return `<div class="productTop"><div class="brand">${mark}<b>GAUGE</b><span>产品项目</span></div><small><i class="dot"></i> 本机工作区</small></div>
 <div class="products"><section class="stack">
 <div class="scope ribbon">${logoField()}</div>
 <div class="productIntro"><div class="between"><h1>产品项目</h1><small>我的项目 · ${list.length}</small></div><p>每个项目独立管理连接、流程、用例与报告。同一项目的多个 Agent 可以共用一套用例。</p></div>${
   list.length
     ? list
         .map(
           (p, i) =>
             `<a class="card productLink" href="/?project=${encodeURIComponent(p.id)}"><span class="mono">${String(i + 1).padStart(2, '0')}</span><i>${icon('layers', 21)}</i><div class="detail"><h3>${esc(p.name)}</h3><small>${esc(p.environment)}</small></div>${icon('right', 17)}</a>`
         )
         .join('')
     : `<div class="productGuide">${[
         ['agents', '接入被测 Agent', '支持通用 HTTP、OpenAI 兼容接口和 Dify。'],
         ['doc', '梳理业务流程', '导入需求，在流程图上检查覆盖情况，给节点补题。'],
         ['check', '核对结果', '逐条查看规则和模型判分，用实际业务数据验证结果。']
       ]
         .map(
           ([key, title, desc]) =>
             `<div class="entry"><i>${icon(key, 19)}</i><div><h3>${title}</h3><p>${desc}</p></div></div>`
         )
         .join('')}</div>`
 }</section>
<section class="card stack"><h2>新建产品项目</h2>${profileFields()}${btn('创建并进入', 'createProject', '', 'primary wide', 'right')}</section></div>`
}

export function downloadCases(items) {
  if (!items.length || items.length > 120) throw Error('请先勾选 1 到 120 道题')
  const cases = items.map(({ title, task, question, expected, role, levels, checks }) => ({
    title,
    task,
    question,
    expected,
    role,
    levels,
    checks
  }))
  const link = document.createElement('a')
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify({ format: 'agent-studio.cases.v1', cases }, null, 2)], {
      type: 'application/json'
    })
  )
  link.download = 'Agent-Cases.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
export async function readCases(file) {
  if (!file || file.size > 7000000) throw Error('请选择 7 MB 内的题集')
  let data
  try {
    data = JSON.parse(await file.text())
  } catch {
    throw Error('题集格式有误，请选择评测台导出的 JSON 文件')
  }
  if (
    data?.format !== 'agent-studio.cases.v1' ||
    !Array.isArray(data.cases) ||
    !data.cases.length ||
    data.cases.length > 120
  )
    throw Error('请导入包含 1 到 120 道题的评测台题集')
  return data.cases.map(({ title, task, question, expected, role, levels, checks }) => ({
    title,
    task,
    question,
    expected,
    role,
    levels,
    checks,
    source: '导入的题集',
    status: '草稿'
  }))
}
