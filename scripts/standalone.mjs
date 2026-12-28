import { readFileSync, writeFileSync } from 'node:fs'
const html = readFileSync('dist/index.html', 'utf8')
const js = readFileSync(
  'dist' + html.match(/src="(\/assets\/[^"]+.js)"/)[1],
  'utf8',
)
const css = readFileSync(
  'dist' + html.match(/href="(\/assets\/[^"]+.css)"/)[1],
  'utf8',
)
if (/<\/script|import\.meta/i.test(js))
  throw Error('Standalone bundle needs escaping or additional resources')
const page = html
  .replace(/<script .*?<\/script>/, '')
  .replace(/<link rel="stylesheet".*?>/, () => '<style>' + css + '</style>')
  .replace(
    '</body>',
    () =>
      '<script type="text/javascript">(()=>{' + js + '\n})()</script></body>',
  )
writeFileSync('dist/AgentArena.html', page)
