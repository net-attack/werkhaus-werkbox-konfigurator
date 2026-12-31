import {readFile, writeFile, mkdir, cp, rm} from 'node:fs/promises'
import {build} from 'vite'
import {marked} from 'marked'

const output = 'site-dist'
await rm(output, {recursive:true, force:true})
await build({base:'./', build:{outDir:`${output}/konfigurator`, emptyOutDir:true}})
await mkdir(`${output}/docs`, {recursive:true})
const pages = [
  ['guide', 'User guide', 'docs/user-guide.md'],
  ['architecture', 'Repository architecture', 'docs/architecture.md'],
  ['workflow', 'Use cases and navigation', 'docs/workflows.md'],
  ['rooms', 'Room and furniture files', 'docs/room-project-format.md'],
  ['photos', 'Photo calibration', 'docs/photo-calibration.md'],
  ['releases', 'Builds and releases', 'docs/releases.md'],
  ['license', 'Licensing', 'LICENSING.md'],
  ['third-party', 'Third-party notices', 'THIRD_PARTY_NOTICES.md']
]
const escape = text => text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
for (const [slug, title, source] of pages) {
  const markdown = await readFile(source, 'utf8')
  const body = marked.parse(markdown.replace(/\]\((LICENSE|COPYRIGHT|THIRD_PARTY_NOTICES\.md|LICENSING\.md|licenses\/[^)]+)\)/g, ']('+'https://github.com/net-attack/werkhaus-werkbox-konfigurator/blob/main/$1)'))
  await writeFile(`${output}/docs/${slug}.html`, `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(title)} · WERKBOX planner</title><link rel="stylesheet" href="../site.css"><header><a href="../">WERKBOX Planer</a><nav><a href="../konfigurator/">Konfigurator</a><a href="guide.html">Anleitung</a><a href="releases.html">Downloads & builds</a></nav></header><main class="document"><article>${body}</article><aside><h2>Documentation</h2>${pages.map(([id,label])=>`<p><a href="${id}.html">${label}</a></p>`).join('')}</aside></main><footer>Independent open source project · GPL-3.0-only</footer></html>`)
}
await cp('site/index.html', `${output}/index.html`)
await cp('site/site.css', `${output}/site.css`)
await cp('LICENSE', `${output}/LICENSE.txt`)
await writeFile(`${output}/.nojekyll`, '')
console.log(`Static site built in ${output}; no private local/ files are copied.`)
