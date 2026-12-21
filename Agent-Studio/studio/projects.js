import { esc, field, input, area, btn, value, icon } from './widgets.js'
export const projectId = new URLSearchParams(location.search).get('project') || ''
export const urlFor = (path) =>
  '/api/' +
  path +
  (path === 'projects' ? '' : (path.includes('?') ? '&' : '?') + 'project=' + encodeURIComponent(projectId))
export const mark = `<svg width="39" height="39" viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" rx="11" fill="#096b56"/><path d="M11 11h18M11 11v18h9l9-18" stroke="#85dfbb" stroke-width="2" fill="none"/><circle cx="11" cy="11" r="4" fill="white"/><circle cx="29" cy="11" r="4" fill="white"/><path d="m17 28 4 4 10-12" stroke="white" stroke-width="3" fill="none"/></svg>`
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
  return `<div class="productTop"><div class="row">${mark}<b>Agent 评测台</b></div><small><i class="dot"></i> 本机工作区</small></div>
 <div class="productIntro"><h1>产品项目</h1><p>每个项目单独管理 Agent、业务流程、用例与报告。同一产品的多个 Agent 可以共用一套用例。</p></div>
 <div class="products"><section class="stack"><h2>我的项目 · ${list.length}</h2>${
   list.length
     ? list
         .map(
           (p) =>
             `<a class="card productLink" href="/?project=${encodeURIComponent(p.id)}"><i>${icon('layers', 21)}</i><div class="detail"><h3>${esc(p.name)}</h3><small>${esc(p.environment)}</small></div>${icon('right', 17)}</a>`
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
