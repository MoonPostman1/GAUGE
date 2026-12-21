// Capture only the runtime packages of the isolated evaluation suite, never the test driver.
const { registerHooks } = require('node:module')
const { appendFileSync } = require('node:fs')
const { fileURLToPath } = require('node:url')
const { resolve, sep } = require('node:path')
const entry = process.argv[1] || ''
if (entry.endsWith('/studio/server.mjs') || entry.endsWith('/promptfoo/dist/src/entrypoint.js')) {
  const modules = resolve(__dirname, '../Agent-Studio/node_modules') + sep
  const seen = new Set()
  registerHooks({
    resolve(id, context, next) {
      const result = next(id, context)
      if (result.url.startsWith('file:')) {
        const file = fileURLToPath(result.url)
        if (file.startsWith(modules)) {
          const parts = file.slice(modules.length).split(sep)
          const pkg = parts.slice(0, parts[0].startsWith('@') ? 2 : 1).join(sep)
          if (!seen.has(pkg)) {
            appendFileSync(process.env.GAUGE_BUILD_TRACE, pkg + '\n')
            seen.add(pkg)
          }
        }
      }
      return result
    }
  })
}
