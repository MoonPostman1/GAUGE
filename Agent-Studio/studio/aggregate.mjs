// Keep individual diagnostic results intact in Promptfoo. Only the core contributes to success.
export default function aggregate(scores, context) {
  const core = context.componentResults.filter((g) => g.assertion?.config?.layer !== 'diagnostic')
  const failed = core.find((g) => !g.pass)
  return {
    pass: core.length > 0 && !failed,
    score: core.length ? core.filter((g) => g.pass).length / core.length : 0,
    reason: failed?.reason || (core.length ? '红线与成功必需项均通过' : '缺少核心判分项')
  }
}
